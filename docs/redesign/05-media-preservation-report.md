# Media preservation report

The working tree supplied `Logo.svg` and `about-me-selica.jpg`. Its pre-existing deletions were `logo-black.png` and `logo.png`. All other original public media, including generic legacy artwork and icons, remain in place. The original application favicon bytes are preserved at `public/legacy-favicon.ico`. Rebranding updates the manifest and the public favicon.

| Source | Inventory and use |
| --- | --- |
| `public/albums/Car-Meet-Prilep/` | 10 JPEGs, including the Cupra and Integra series. Originals range from 4217 × 3163 to 5333 × 4000. |
| `public/albums/Localy-Hated/` | 3 JPEGs at 1024 × 768 or 300 × 225, and one JSON EXIF sidecar. |
| `public/hero.jpg` | 4000 × 5000 nighttime portrait, used in Selected Work and as the source of the site sharing image. |
| `public/about-me-selica.jpg` | 4000 × 5333 portrait, used in the homepage preview and About page. |
| `public/Logo.svg` | 2525 × 3041 supplied artwork used in the header, menu and footer. New favicon and touch icons derive from its embedded artwork. |

### Homepage order

1. Localy Hated purple BMW, `carmeet_5-1024x768.jpg`
2. Nighttime portrait, `hero.jpg`
3. Cupra three-quarter view, `cupra_1.jpg`
4. Integra rear view, `integra.jpg`
5. Cupra badge, `cupra_3.jpg`
6. Localy Hated trophy lineup, `carmeet_11-1-1024x768.jpg`
7. Integra wheel, `integra_2.jpg`
8. Integra cockpit, `integra_3.jpg`
9. Cupra hood, `cupra_2.jpg`
10. Cupra framed by a tree, `cupra_4.jpg`

The two existing albums map to Automotive and retain their derived tags and original URLs. The other listed disciplines appear as services. No verified client logos, local films, or separate project galleries for the other disciplines were located.

The remaining public originals include the earlier profile illustration, generic preview artwork, texture, framework artwork, generic logos and legacy touch icons. They remain in their original folders. SHA-256 validation covered 39 pre-edit public files. The 38 media and sidecar checksums match, and the updated web manifest is the sole changed file in that inventory.

Fourteen JPEGs have 80 separately stored WebP displays from 360 to 2560px, bounded by source width. Thumbnails select through their own `sizes`, and the lightbox can request a larger display or zoom variant. The original paths remain readable. Files outside the generated manifest use Next Image on demand. Optional regeneration uses `node scripts/prepare-gallery-variants.mjs` with the Sharp dependency supplied by the locked Next.js installation.

The logo’s WebP display files come from the original SVG’s embedded artwork. The picture element retains `/Logo.svg` as its fallback. The manifest lists lightweight PNG icons derived from the same artwork. New icons and both 1200 × 630 sharing JPEGs are separate files from their supplied sources.

## Original public file inventory

Hashes were recorded before edits. The manifest hash is the baseline for its intentional update.

| Path | Pre-edit SHA-256 | Final comparison |
| --- | --- | --- |
| `public/Logo.svg` | `66fed95631bcc58477ad0b17e2a004b5654c70504ca6a8899fd709a6264ab046` | Identical |
| `public/about-me-selica.jpg` | `332a53634b3c413c6b37a5c2892f947ee2ec6063bd254e2babf5b6ec7fd84c49` | Identical |
| `public/albums/Car-Meet-Prilep/cupra.jpg` | `19ad9149a9e52158288685995c32d68ea4eef0ce20bc445430ced10a701a5c50` | Identical |
| `public/albums/Car-Meet-Prilep/cupra_1.jpg` | `6c10b1a76e414b3a6dd431db52223970c096fa960f1960286051a8382956ef46` | Identical |
| `public/albums/Car-Meet-Prilep/cupra_2.jpg` | `5dbbca738c156898fa97e155ab218254020195b8bdd4df96cd6365b0200f3710` | Identical |
| `public/albums/Car-Meet-Prilep/cupra_3.jpg` | `8478e592dfa0176fb497d08c1aeaa8acc3f3be4a0935e9bc6a024aa9f868d449` | Identical |
| `public/albums/Car-Meet-Prilep/cupra_4.jpg` | `2af077096cdbb8274df7bd515ad1a07326baa5890caab6102a14d11ab5dd1c57` | Identical |
| `public/albums/Car-Meet-Prilep/cupra_5.jpg` | `b24507a652316ff41a05a83ddc6de413081c6a9e945d615c84e606e4c7dd61e3` | Identical |
| `public/albums/Car-Meet-Prilep/integra.jpg` | `b2be43b4036e30d57b4d01027303b354338a769c1141b1a76eafaff1915230b4` | Identical |
| `public/albums/Car-Meet-Prilep/integra_1.jpg` | `c26065a3119fa1298b2b2e33febc73d4acee96ad45a37955659f855e4773d1a0` | Identical |
| `public/albums/Car-Meet-Prilep/integra_2.jpg` | `fabb1acf2d1f7515aa93be371e968082839948bbe6d123641f28a4cb8d94c863` | Identical |
| `public/albums/Car-Meet-Prilep/integra_3.jpg` | `9eb6faa40b67ef37ebfdef4a1a9191019493f311671dd971110ad9ddf7e508be` | Identical |
| `public/albums/Localy-Hated/carmeet_11-1-1024x768.jpg` | `ea9f42a72157f8da3648a5f63ef0dc583ce76d0726e6fefa0c43ec7ee902f989` | Identical |
| `public/albums/Localy-Hated/carmeet_11-1-1024x768.json` | `4c228acfb01eef2c20a72d72f45e2e742be5999e92cad6fc790ba8e0e38c0b0c` | Identical |
| `public/albums/Localy-Hated/carmeet_14-2-300x225.jpg` | `1aaca5b70205e0b8cdf9325230cdb552ffb394aeade8e074a0f144466b9a6aa9` | Identical |
| `public/albums/Localy-Hated/carmeet_5-1024x768.jpg` | `2d18fd0855e98558ec0179394054337d0340a58d8d0087ed290cf1854c3bc173` | Identical |
| `public/andrej-pechinski.png` | `b8870c3af6b59c6e3792f343b8cd45e634aefc6345f159244fd6da02a8abd070` | Identical |
| `public/android-chrome-192x192.png` | `02f8a402701c943bd9115feea73c96fec30c1f49596044298ec2f44e45745729` | Identical |
| `public/android-chrome-512x512.png` | `6c5fdbd887c753f95d31aa1693d130f5064c33ab59f1ab7fa09f00843aaa69a2` | Identical |
| `public/apple-touch-icon.png` | `f5e6271909ae78420bbc21b06c325306c7c9da6059411e8bdba70c20b54dafac` | Identical |
| `public/banner.png` | `1bcf4593a36b4664ff8f291c5937fa962d9183f95f24a1d17df07a74d6f6cb09` | Identical |
| `public/castleblueprint.jpeg` | `9d58fa1b9d9c038de19097129166f8f6119abf53c7720f9c63f938af8d862184` | Identical |
| `public/castleresults.jpeg` | `6c147f668a0b9050d78e9a989c60def5ec3e25f2a6307e56996b2f840726ab0f` | Identical |
| `public/favicon-16x16.png` | `8f4bb81322adcae594982cb0d2e3c3335f3d9c7d74c0c502c8bbbdf1d1cdfc9d` | Identical |
| `public/favicon-32x32.png` | `5135c8088aff3ae126995d8c2446bd9c478721e21507ee4cc58330211edb5ab6` | Identical |
| `public/header.png` | `5f17fbff2410e1b79f72cdb9b26f1d2f7b64a25427a4238cad8015dbef6fa0e0` | Identical |
| `public/hero.jpg` | `53d7268988186a023ba116d65b74c7960b00a158c0a47726efbf2061e656b2d6` | Identical |
| `public/logos/amazon.png` | `82081fb8ee61000a33262cb377ba7232ab6bb3a2a1e144d20fa01c4ea86328b9` | Identical |
| `public/logos/digital-ocean.svg` | `8452734a380879f4392346ed39944f2a96f1391e3725d0ab1ec1bdbe53a483ca` | Identical |
| `public/logos/google.webp` | `c228fab12ef48d546e07b60453600c80ff2cf48b0ae27f0afe35f410f23f7c1e` | Identical |
| `public/logos/meta.png` | `d577198130d641e753e3d89a453ffcc7650e4f40b62cd0063ab152f8e55443b0` | Identical |
| `public/logos/netflix.png` | `0ad61b3a6cbc55fbef342edaca83a213c89c00588c55bdaaa4c827432a5b3a62` | Identical |
| `public/logos/onlyfans.png` | `1fda35537e4907828440dc8d1426ca03a458247b55022e0896ec74094ad00c5a` | Identical |
| `public/logos/uber.png` | `3f36ea0aeabd15d04427bfb9015562ca6b7168f07294034979216c589949034d` | Identical |
| `public/logos/vercel.png` | `720a5d3b2a68c20d81312304a3ed6d08352ec7a956151ae9b271ed47eab29a02` | Identical |
| `public/next.svg` | `55995dfad6ecb4945a1e856ddca03c5e16aa5bf13fd21b4df6a74ae79357bcfc` | Identical |
| `public/noise.webp` | `6f874a8481dc41fe2793f9e0da09de58d5d392a576a3e6c008af221b82c6e24b` | Identical |
| `public/site.webmanifest` | `7a9e07ce1f7386689917602ddc5a75750ad842e605ff764f67173529c181bf04` | Rebranded |
| `public/vercel.svg` | `49a44555001e0ab4071d9dfa4bd27cc2bf111039f4bc5228eee9d38a61c4dd91` | Identical |
