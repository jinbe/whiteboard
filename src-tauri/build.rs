fn main() {
    println!("cargo:rustc-env=WHITEBOARD_TARGET={}", std::env::var("TARGET").unwrap());
    tauri_build::build()
}
