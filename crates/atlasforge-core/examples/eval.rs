//! Loads a build and evaluates Lua against it:
//! `cargo run -p atlasforge-core --release --example eval -- build.xml "return build.calcsTab.mainOutput.Speed"`

use atlasforge_core::{Engine, EngineConfig};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut args = std::env::args().skip(1);
    let (Some(path), Some(chunk)) = (args.next(), args.next()) else {
        return Err("usage: eval <build.xml> <lua chunk>".into());
    };
    let xml = std::fs::read_to_string(std::path::absolute(&path)?)?;
    let mut engine = Engine::new(&EngineConfig::default())?;
    engine.load_xml(&xml, "eval")?;
    println!("{}", engine.eval(&chunk)?);
    Ok(())
}
