//! Boots the engine, loads a build and prints its stats, timings and memory use.
//!
//!     cargo run -p atlasforge-core --release --example probe
//!     cargo run -p atlasforge-core --release --example probe -- path\to\build.xml
//!
//! The optional file may hold build XML or a PoB build code.

use std::time::Instant;

use atlasforge_core::{Engine, EngineConfig};

fn process_mb() -> f64 {
    memory_stats::memory_stats()
        .map(|m| m.physical_mem as f64 / 1_048_576.0)
        .unwrap_or(f64::NAN)
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    // Read the build before the engine changes the working directory.
    let build = std::env::args().nth(1).map(std::fs::read_to_string).transpose()?;

    let base_mb = process_mb();
    let started = Instant::now();
    let mut engine = Engine::new(&EngineConfig::default())?;
    println!(
        "engine startup      {:>8.2} s    process {:>5.0} MB   (Lua heap {:.0} MB)",
        started.elapsed().as_secs_f64(),
        process_mb() - base_mb,
        engine.lua_memory_bytes() as f64 / 1_048_576.0,
    );

    let started = Instant::now();
    match &build {
        Some(text) => engine.load_build_code(text)?,
        None => engine.new_build()?,
    }
    println!("load + calculate    {:>8.1} ms", started.elapsed().as_secs_f64() * 1000.0);

    let runs = 20;
    let started = Instant::now();
    for _ in 0..runs {
        engine.recalculate()?;
    }
    println!(
        "full recalculation  {:>8.1} ms   (average of {runs})",
        started.elapsed().as_secs_f64() * 1000.0 / runs as f64
    );

    let stats = engine.stats()?;
    println!(
        "memory now                       process {:>5.0} MB   (Lua heap {:.0} MB)",
        process_mb() - base_mb,
        engine.lua_memory_bytes() as f64 / 1_048_576.0,
    );
    let started = Instant::now();
    engine.collect_garbage()?;
    println!(
        "after full GC       {:>8.1} ms   process {:>5.0} MB   (Lua heap {:.0} MB)\n",
        started.elapsed().as_secs_f64() * 1000.0,
        process_mb() - base_mb,
        engine.lua_memory_bytes() as f64 / 1_048_576.0,
    );

    let c = &stats.character;
    println!(
        "Level {} {} {}   main skill: {}",
        c.level.map(|l| l.to_string()).unwrap_or_else(|| "?".into()),
        c.class_name.as_deref().unwrap_or("?"),
        c.ascendancy.as_deref().unwrap_or(""),
        c.main_skill.as_deref().unwrap_or("none"),
    );
    for stat in &stats.display {
        let value = match stat.scale.as_deref() {
            Some("percent") => stat.value * 100.0,
            Some("modifier") => stat.value * 100.0 - 100.0,
            _ => stat.value,
        };
        println!("  {:<36} {:>14.2}", stat.label, value);
    }
    println!("\n{} numeric output values available", stats.output.len());
    Ok(())
}
