//! PoB's skill icons and gem tooltip backgrounds, as PNGs the page can show. PoB ships them as
//! zstd-compressed DDS texture arrays (`Data/Skills/gem-icons_*.dds.zst` and
//! `gem-backgrounds_*.dds.zst`), one picture per array layer.

use std::collections::HashMap;
use std::io::Read;
use std::path::Path;
use std::sync::{Arc, Mutex, MutexGuard, OnceLock, PoisonError};

const DXGI_R8G8B8A8_UNORM: u32 = 28;
const DXGI_BC1_UNORM: u32 = 71;
const DXGI_BC7_UNORM: u32 = 98;
const DXGI_BC7_UNORM_SRGB: u32 = 99;
const DDS_HEADER_BYTES: usize = 148;

type Png = Arc<Vec<u8>>;

#[derive(Debug, PartialEq)]
pub enum IconError {
    /// PoB ships no such picture: an unknown atlas, or a layer past its end.
    NotFound,
    /// PoB's atlas is there but could not be read or decoded.
    Broken(String),
}

impl<E: std::fmt::Display> From<E> for IconError {
    fn from(err: E) -> Self {
        IconError::Broken(err.to_string())
    }
}

fn broken(what: &str) -> IconError {
    IconError::Broken(what.to_owned())
}

/// A cache stays usable after a panic elsewhere: it only ever holds finished pictures.
fn lock<T>(cache: &Mutex<T>) -> MutexGuard<'_, T> {
    cache.lock().unwrap_or_else(PoisonError::into_inner)
}

struct Atlas {
    width: usize,
    height: usize,
    format: u32,
    mips: usize,
    layers: usize,
    pixels: Vec<u8>,
}

/// The picture at `layer` (counted from 1, as PoB's `SkillAssets.lua` counts) of `atlas`, a
/// `gem-icons_*.dds.zst` or `gem-backgrounds_*.dds.zst` file in PoB's `Data/Skills`, as PNG.
pub fn png(pob_src: &Path, atlas: &str, layer: usize) -> Result<Vec<u8>, IconError> {
    static PNGS: OnceLock<Mutex<HashMap<(String, usize), Png>>> = OnceLock::new();
    let key = (atlas.to_owned(), layer);
    let pngs = PNGS.get_or_init(Default::default);
    if let Some(png) = lock(pngs).get(&key) {
        return Ok(png.as_ref().clone());
    }
    let index = layer.checked_sub(1).ok_or(IconError::NotFound)?;
    let (rgba, width, height) = if atlas.starts_with("gem-backgrounds_") && known(atlas) {
        background_layer(pob_src, atlas, index)?
    } else {
        let atlas = load(pob_src, atlas)?;
        (atlas.layer_rgba(index)?, atlas.width, atlas.height)
    };
    let png = encode_png(&rgba, width, height)?;
    lock(pngs).insert(key, Arc::new(png.clone()));
    Ok(png)
}

fn load(pob_src: &Path, name: &str) -> Result<Arc<Atlas>, IconError> {
    static ATLASES: OnceLock<Mutex<HashMap<String, Arc<Atlas>>>> = OnceLock::new();
    let atlases = ATLASES.get_or_init(Default::default);
    if let Some(atlas) = lock(atlases).get(name) {
        return Ok(atlas.clone());
    }
    if !name.starts_with("gem-icons_") || !known(name) {
        return Err(IconError::NotFound);
    }
    let compressed = read_atlas(pob_src, name)?;
    let atlas = Arc::new(parse_dds(&zstd::decode_all(compressed.as_slice())?)?);
    lock(atlases).insert(name.to_owned(), atlas.clone());
    Ok(atlas)
}

fn read_atlas(pob_src: &Path, name: &str) -> Result<Vec<u8>, IconError> {
    std::fs::read(pob_src.join("Data").join("Skills").join(name)).map_err(|err| match err.kind() {
        std::io::ErrorKind::NotFound => IconError::NotFound,
        _ => err.into(),
    })
}

fn known(name: &str) -> bool {
    name.ends_with(".dds.zst") && name.chars().all(|c| c.is_ascii_alphanumeric() || "._-".contains(c))
}

/// One layer of a background atlas. Unpacked, those atlases are about a hundred megabytes each, so
/// this streams past the layers before it instead of keeping the atlas.
fn background_layer(pob_src: &Path, name: &str, layer: usize) -> Result<(Vec<u8>, usize, usize), IconError> {
    let file = std::fs::File::open(pob_src.join("Data").join("Skills").join(name)).map_err(|err| match err.kind() {
        std::io::ErrorKind::NotFound => IconError::NotFound,
        _ => err.into(),
    })?;
    let mut stream = zstd::stream::read::Decoder::new(file)?;
    let mut header = vec![0u8; DDS_HEADER_BYTES];
    stream.read_exact(&mut header)?;
    let atlas = parse_dds(&header)?;
    if layer >= atlas.layers {
        return Err(IconError::NotFound);
    }
    std::io::copy(&mut (&mut stream).take((layer * atlas.layer_stride()) as u64), &mut std::io::sink())?;
    let mut data = vec![0u8; atlas.mip_bytes(atlas.width, atlas.height)];
    stream.read_exact(&mut data)?;
    Ok((atlas.decode(&data)?, atlas.width, atlas.height))
}

/// Reads a DDS file with a DX10 header, the only kind PoB's skill atlases use.
fn parse_dds(bytes: &[u8]) -> Result<Atlas, IconError> {
    let u32_at = |offset: usize| {
        bytes.get(offset..offset + 4).map(|b| u32::from_le_bytes([b[0], b[1], b[2], b[3]])).ok_or_else(|| broken("DDS header is cut short"))
    };
    if bytes.get(0..4) != Some(b"DDS ") || bytes.get(84..88) != Some(b"DX10") {
        return Err(broken("not a DDS file with a DX10 header"));
    }
    let atlas = Atlas {
        height: u32_at(12)? as usize,
        width: u32_at(16)? as usize,
        mips: (u32_at(28)? as usize).max(1),
        format: u32_at(128)?,
        layers: (u32_at(140)? as usize).max(1),
        pixels: bytes.get(DDS_HEADER_BYTES..).unwrap_or_default().to_vec(),
    };
    if !matches!(atlas.format, DXGI_BC1_UNORM | DXGI_BC7_UNORM | DXGI_BC7_UNORM_SRGB | DXGI_R8G8B8A8_UNORM) {
        return Err(IconError::Broken(format!("unsupported DXGI format {}", atlas.format)));
    }
    Ok(atlas)
}

impl Atlas {
    fn mip_bytes(&self, width: usize, height: usize) -> usize {
        match self.format {
            DXGI_BC1_UNORM => width.div_ceil(4) * height.div_ceil(4) * 8,
            DXGI_BC7_UNORM | DXGI_BC7_UNORM_SRGB => width.div_ceil(4) * height.div_ceil(4) * 16,
            _ => width * height * 4,
        }
    }

    /// The bytes of one layer: each layer holds its whole mip chain.
    fn layer_stride(&self) -> usize {
        (0..self.mips)
            .map(|mip| self.mip_bytes((self.width >> mip).max(1), (self.height >> mip).max(1)))
            .sum()
    }

    /// A layer's top mip level as RGBA.
    fn decode(&self, data: &[u8]) -> Result<Vec<u8>, IconError> {
        Ok(match self.format {
            DXGI_BC1_UNORM => decode_bc1(data, self.width, self.height),
            DXGI_BC7_UNORM | DXGI_BC7_UNORM_SRGB => {
                let mut pixels = vec![0u32; self.width * self.height];
                texture2ddecoder::decode_bc7(data, self.width, self.height, &mut pixels)?;
                pixels
                    .iter()
                    .flat_map(|pixel| {
                        let [b, g, r, a] = pixel.to_le_bytes();
                        [r, g, b, a]
                    })
                    .collect()
            }
            _ => data.to_vec(),
        })
    }

    fn layer_rgba(&self, layer: usize) -> Result<Vec<u8>, IconError> {
        if layer >= self.layers {
            return Err(IconError::NotFound);
        }
        let start = layer * self.layer_stride();
        let data = self.pixels.get(start..start + self.mip_bytes(self.width, self.height)).ok_or_else(|| broken("atlas is shorter than its header says"))?;
        self.decode(data)
    }
}

fn decode_bc1(data: &[u8], width: usize, height: usize) -> Vec<u8> {
    let mut rgba = vec![0u8; width * height * 4];
    let blocks_wide = width.div_ceil(4);
    for (index, block) in data.as_chunks::<8>().0.iter().enumerate() {
        let (bx, by) = (index % blocks_wide * 4, index / blocks_wide * 4);
        let c0 = u16::from_le_bytes([block[0], block[1]]);
        let c1 = u16::from_le_bytes([block[2], block[3]]);
        let [r0, g0, b0] = rgb565(c0);
        let [r1, g1, b1] = rgb565(c1);
        let mix = |a: u8, b: u8, wa: u16, wb: u16| ((a as u16 * wa + b as u16 * wb) / (wa + wb)) as u8;
        let palette: [[u8; 4]; 4] = if c0 > c1 {
            [
                [r0, g0, b0, 255],
                [r1, g1, b1, 255],
                [mix(r0, r1, 2, 1), mix(g0, g1, 2, 1), mix(b0, b1, 2, 1), 255],
                [mix(r0, r1, 1, 2), mix(g0, g1, 1, 2), mix(b0, b1, 1, 2), 255],
            ]
        } else {
            [
                [r0, g0, b0, 255],
                [r1, g1, b1, 255],
                [mix(r0, r1, 1, 1), mix(g0, g1, 1, 1), mix(b0, b1, 1, 1), 255],
                [0, 0, 0, 0],
            ]
        };
        let indices = u32::from_le_bytes([block[4], block[5], block[6], block[7]]);
        for pixel in 0..16 {
            let (x, y) = (bx + pixel % 4, by + pixel / 4);
            if x < width && y < height {
                let color = palette[(indices >> (pixel * 2) & 0b11) as usize];
                rgba[(y * width + x) * 4..][..4].copy_from_slice(&color);
            }
        }
    }
    rgba
}

fn rgb565(color: u16) -> [u8; 3] {
    let expand = |value: u16, bits: u32| ((value as u32 * 255 + ((1 << bits) - 1) / 2) / ((1 << bits) - 1)) as u8;
    [expand(color >> 11, 5), expand(color >> 5 & 0x3f, 6), expand(color & 0x1f, 5)]
}

fn encode_png(rgba: &[u8], width: usize, height: usize) -> Result<Vec<u8>, IconError> {
    let mut out = Vec::new();
    let mut encoder = png::Encoder::new(&mut out, width as u32, height as u32);
    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    let mut writer = encoder.write_header()?;
    writer.write_image_data(rgba)?;
    writer.finish()?;
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pob_src() -> std::path::PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../engine/pob2/src")
    }

    #[test]
    fn decodes_skill_icons_from_pobs_atlas() {
        let atlas = load(&pob_src(), "gem-icons_64_64_BC1.dds.zst").expect("PoB ships the icon atlas");
        assert_eq!((atlas.width, atlas.height, atlas.format), (64, 64, DXGI_BC1_UNORM));
        let rgba = atlas.layer_rgba(215).expect("a layer");
        assert_eq!(rgba.len(), 64 * 64 * 4);
        let colours: std::collections::HashSet<&[u8]> = rgba.chunks(4).collect();
        assert!(colours.len() > 50, "an icon, not a flat colour: {} colours", colours.len());
        assert_eq!(atlas.layer_rgba(atlas.layers).err(), Some(IconError::NotFound));

        let icon = png(&pob_src(), "gem-icons_64_64_BC1.dds.zst", 216).expect("png");
        assert_eq!(&icon[1..4], b"PNG");
        assert_eq!(png(&pob_src(), "../act_str.lua", 1).err(), Some(IconError::NotFound), "only icon atlases are served");
        assert_eq!(png(&pob_src(), "gem-icons_64_64_BC1.dds.zst", 0).err(), Some(IconError::NotFound), "layers count from 1");
        assert_eq!(png(&pob_src(), "gem-icons_1_1_BC1.dds.zst", 1).err(), Some(IconError::NotFound), "a missing atlas is not found");
    }

    #[test]
    fn decodes_gem_backgrounds_from_pobs_atlas() {
        let (rgba, width, height) =
            background_layer(&pob_src(), "gem-backgrounds_708_380_BC7.dds.zst", 82).expect("Sunder's background");
        assert_eq!((width, height, rgba.len()), (708, 380, 708 * 380 * 4));
        let colours: std::collections::HashSet<&[u8]> = rgba.chunks(4).collect();
        assert!(colours.len() > 1000, "a picture, not a flat colour: {} colours", colours.len());
        let art = png(&pob_src(), "gem-backgrounds_708_380_BC7.dds.zst", 83).expect("png");
        assert_eq!(&art[1..4], b"PNG");
    }
}
