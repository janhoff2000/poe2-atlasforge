//! PoB build codes: zlib-compressed build XML, encoded as URL-safe base64.

use std::io::{Read, Write};

use base64::alphabet;
use base64::engine::general_purpose::{GeneralPurpose, GeneralPurposeConfig};
use base64::engine::DecodePaddingMode;
use base64::Engine as _;
use flate2::read::{DeflateDecoder, ZlibDecoder};
use flate2::write::{GzEncoder, ZlibEncoder};
use flate2::Compression;

use crate::{Error, Result};

const URL_SAFE_LENIENT: GeneralPurpose = GeneralPurpose::new(
    &alphabet::URL_SAFE,
    GeneralPurposeConfig::new().with_decode_padding_mode(DecodePaddingMode::Indifferent),
);

/// Turns a PoB build code (or raw build XML) into build XML.
pub fn decode_build_code(code: &str) -> Result<String> {
    let code = code.trim();
    if code.starts_with('<') {
        return Ok(code.to_owned());
    }
    let normalized: String = code
        .chars()
        .filter(|c| !c.is_whitespace())
        .map(|c| match c {
            '+' => '-',
            '/' => '_',
            c => c,
        })
        .collect();
    let compressed = URL_SAFE_LENIENT
        .decode(normalized)
        .map_err(|e| Error::BuildCode(format!("not valid base64 ({e})")))?;
    let xml = inflate(&compressed).map_err(|e| Error::BuildCode(format!("could not decompress ({e})")))?;
    String::from_utf8(xml).map_err(|_| Error::BuildCode("decoded build is not text".into()))
}

/// Turns build XML into a PoB build code.
pub fn encode_build_code(xml: &str) -> Result<String> {
    Ok(URL_SAFE_LENIENT.encode(deflate(xml.as_bytes(), false)?))
}

/// zlib first (what PoB writes), raw deflate as a fallback.
pub(crate) fn inflate(data: &[u8]) -> std::io::Result<Vec<u8>> {
    let mut out = Vec::new();
    if data.starts_with(&[0x1f, 0x8b]) {
        flate2::read::GzDecoder::new(data).read_to_end(&mut out)?;
        return Ok(out);
    }
    if ZlibDecoder::new(data).read_to_end(&mut out).is_ok() {
        return Ok(out);
    }
    out.clear();
    DeflateDecoder::new(data).read_to_end(&mut out)?;
    Ok(out)
}

pub(crate) fn deflate(data: &[u8], gzip: bool) -> std::io::Result<Vec<u8>> {
    if gzip {
        let mut enc = GzEncoder::new(Vec::new(), Compression::default());
        enc.write_all(data)?;
        enc.finish()
    } else {
        let mut enc = ZlibEncoder::new(Vec::new(), Compression::default());
        enc.write_all(data)?;
        enc.finish()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trips_build_xml() {
        let xml = "<PathOfBuilding2><Build level=\"90\"/></PathOfBuilding2>";
        let code = encode_build_code(xml).unwrap();
        assert_eq!(decode_build_code(&code).unwrap(), xml);
    }

    #[test]
    fn passes_raw_xml_through() {
        assert_eq!(decode_build_code("  <Build/> ").unwrap(), "<Build/>");
    }
}
