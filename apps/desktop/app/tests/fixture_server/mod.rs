use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::thread::JoinHandle;

/// answers one request and hands back the request text it received
pub struct Server {
    pub base_url: String,
    handle: JoinHandle<String>,
}

impl Server {
    pub fn request_text(self) -> String {
        self.handle.join().expect("fixture server thread")
    }
}

fn read_request(stream: &mut TcpStream) -> String {
    let mut received = Vec::new();
    let mut chunk = [0_u8; 4096];

    loop {
        let length = stream.read(&mut chunk).expect("read request");
        assert_ne!(length, 0, "client closed before sending a whole request");
        received.extend_from_slice(&chunk[..length]);

        let text = String::from_utf8_lossy(&received).to_string();
        let Some((head, body)) = text.split_once("\r\n\r\n") else {
            continue;
        };
        let expected_length = head
            .lines()
            .find_map(|line| {
                line.to_ascii_lowercase()
                    .strip_prefix("content-length:")
                    .map(str::to_owned)
            })
            .map(|value| value.trim().parse::<usize>().expect("content-length"))
            .unwrap_or(0);
        if body.len() >= expected_length {
            return text;
        }
    }
}

pub fn serve_once(status_line: &str, extra_headers: &str, body: &str) -> Server {
    let listener = TcpListener::bind("127.0.0.1:0").expect("bind fixture server");
    let base_url = format!("http://{}", listener.local_addr().expect("server address"));
    let response = format!(
        "HTTP/1.1 {status_line}\r\ncontent-type: application/json\r\n{extra_headers}content-length: {}\r\nconnection: close\r\n\r\n{body}",
        body.len()
    );

    let handle = std::thread::spawn(move || {
        let (mut stream, _) = listener.accept().expect("accept request");
        let request = read_request(&mut stream);
        stream
            .write_all(response.as_bytes())
            .expect("write response");
        request
    });

    Server { base_url, handle }
}
