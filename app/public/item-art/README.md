# Item art

The WebP images are © Grinding Gear Games and are excluded from the project's MIT licence.
They come from [RePoE's Path of Exile 2 export](https://repoe-fork.github.io/poe2/).

Run `bun run fetch-item-art` from `app` after updating PoB. Pass `--refresh` to replace
images whose artwork changed at the same source path. The script matches base items by
game ID, socketables by name and uniques by title, then writes `src/items/item-art.json`. Items that share
a source image use the same local file.
