//! "Log in with FACEIT" for a desktop app.
//!
//! FACEIT redirects the browser back to a single registered URL. We listen on a
//! fixed loopback port, open the system browser on the FACEIT login page, and
//! wait for the redirect. Tokens may arrive in the query string or in the URL
//! fragment (implicit flow); the fragment never reaches a server, so we serve a
//! tiny page that moves it into the query string and calls us again.

use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::time::{Duration, Instant};

const LOGIN_TIMEOUT: Duration = Duration::from_secs(300);

const FRAGMENT_PAGE: &str = r#"<!doctype html><html><head><meta charset="utf-8"><title>FACEIT Team Tracker</title></head>
<body style="font-family:system-ui;background:#0f1115;color:#e6e8ee;text-align:center;padding-top:80px">
<p id="m">Finishing login…</p>
<script>
  if (location.hash.length > 1) {
    location.replace("/callback?" + location.hash.slice(1));
  } else {
    document.getElementById("m").textContent = "Login did not return any data. You can close this tab and try again.";
  }
</script></body></html>"#;

const DONE_PAGE: &str = r#"<!doctype html><html><head><meta charset="utf-8"><title>FACEIT Team Tracker</title></head>
<body style="font-family:system-ui;background:#0f1115;color:#e6e8ee;text-align:center;padding-top:80px">
<h2 style="color:#ff5500">You're logged in</h2><p>You can close this tab and go back to FACEIT Team Tracker.</p>
</body></html>"#;

/// Path and query of the first request line, e.g. "/callback?code=abc".
fn request_target(stream: &mut TcpStream) -> Option<String> {
    stream.set_read_timeout(Some(Duration::from_secs(5))).ok()?;
    let mut buf = [0u8; 8192];
    let n = stream.read(&mut buf).ok()?;
    let head = String::from_utf8_lossy(&buf[..n]);
    let line = head.lines().next()?;
    let mut parts = line.split_whitespace();
    if parts.next()? != "GET" {
        return None;
    }
    parts.next().map(str::to_owned)
}

fn respond(stream: &mut TcpStream, body: &str) {
    let _ = write!(
        stream,
        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\nCache-Control: no-store\r\n\r\n{}",
        body.len(),
        body
    );
    let _ = stream.flush();
}

/// Returns the raw query string ("access_token=...&state=...") of the callback.
pub fn wait_for_callback(listener: TcpListener) -> Result<String, String> {
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    let started = Instant::now();
    while started.elapsed() < LOGIN_TIMEOUT {
        match listener.accept() {
            Ok((mut stream, _)) => {
                let _ = stream.set_nonblocking(false);
                let Some(target) = request_target(&mut stream) else { continue };
                if !target.starts_with("/callback") {
                    respond(&mut stream, "Not found");
                    continue;
                }
                match target.split_once('?') {
                    Some((_, query)) if !query.is_empty() => {
                        respond(&mut stream, DONE_PAGE);
                        return Ok(query.to_owned());
                    }
                    _ => respond(&mut stream, FRAGMENT_PAGE),
                }
            }
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                std::thread::sleep(Duration::from_millis(100));
            }
            Err(e) => return Err(e.to_string()),
        }
    }
    Err("Login timed out. Please try again.".into())
}

#[tauri::command]
pub async fn faceit_login(app: tauri::AppHandle, auth_url: String, port: u16) -> Result<String, String> {
    use tauri_plugin_opener::OpenerExt;

    if !auth_url.starts_with("https://accounts.faceit.com/") {
        return Err("Refusing to open an unexpected login URL.".into());
    }
    let listener = TcpListener::bind(("127.0.0.1", port))
        .map_err(|e| format!("Could not listen on port {port} for the login redirect: {e}"))?;
    app.opener()
        .open_url(auth_url, None::<&str>)
        .map_err(|e| format!("Could not open the browser: {e}"))?;
    tauri::async_runtime::spawn_blocking(move || wait_for_callback(listener))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpStream;

    fn get(port: u16, path: &str) -> String {
        let mut s = TcpStream::connect(("127.0.0.1", port)).unwrap();
        write!(s, "GET {path} HTTP/1.1\r\nHost: localhost\r\n\r\n").unwrap();
        let mut out = String::new();
        s.read_to_string(&mut out).unwrap();
        out
    }

    #[test]
    fn fragment_then_query() {
        let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let port = listener.local_addr().unwrap().port();
        let handle = std::thread::spawn(move || wait_for_callback(listener));
        assert!(get(port, "/callback").contains("location.hash"));
        assert!(get(port, "/callback?access_token=abc&state=xyz").contains("logged in"));
        assert_eq!(handle.join().unwrap().unwrap(), "access_token=abc&state=xyz");
    }
}
