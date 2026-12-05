# Bronnen van de texturen en de lucht (3D-woning, versie 2)

Gedownload op 05-12-2026 van Poly Haven, met akkoord van Jeremiah (*"Ja doe de download maar"*, 05-12-2026). Alle bestanden: licentie **CC0** (publiek domein, vrij te gebruiken, ook commercieel, geen naamsvermelding verplicht; zie https://polyhaven.com/license). Resolutie 1k (1024 px), JPG voor texturen, Radiance .hdr voor de lucht. Totaal **5.725.913 bytes (5,5 MB)**.

Keuze gemaakt uit voorbeeldplaatjes van Poly Haven (vergeleken: `red_brick_03`, `red_bricks_04`, `brown_brick_02`, `brick_wall_001`; `grey_roof_tiles`, `grey_roof_tiles_02`, `roof_tiles_14`, `clay_roof_tiles_02`; `floor_klinkers_01`, `floor_klinkers_04`; zes avondluchten *puresky*).

| Wat | Poly Haven-naam en pagina | Bestand | Bytes | Echte maat van één tegel | Makers |
|---|---|---|---|---|---|
| Gevel: donker rood-bruine baksteen met voegen | Brick Wall 001, https://polyhaven.com/a/brick_wall_001 | `brick_wall_001_diffuse_1k.jpg` (kleur) | 574.381 | 3 × 3 m | Rob Tuytel, Dimitrios Savva |
| | | `brick_wall_001_nor_gl_1k.jpg` (normal, OpenGL) | 295.279 | | |
| | | `brick_wall_001_rough_1k.jpg` (ruwheid) | 211.093 | | |
| Dak: antraciet dakpannen | Grey Roof Tiles, https://polyhaven.com/a/grey_roof_tiles | `grey_roof_tiles_diff_1k.jpg` | 596.156 | 3 × 3 m | Rob Tuytel |
| | | `grey_roof_tiles_nor_gl_1k.jpg` | 522.186 | | |
| | | `grey_roof_tiles_rough_1k.jpg` | 260.780 | | |
| Straat: klinkers | Floor Klinkers 01, https://polyhaven.com/a/floor_klinkers_01 | `floor_klinkers_01_diff_1k.jpg` | 950.011 | 1,2 × 1,2 m | Rob Tuytel |
| | | `floor_klinkers_01_nor_gl_1k.jpg` | 884.658 | | |
| | | `floor_klinkers_01_rough_1k.jpg` | 241.122 | | |
| Lucht en licht: avondlucht met lage zon en zachte wolken | Belfast Sunset (Pure Sky), https://polyhaven.com/a/belfast_sunset_puresky | `belfast_sunset_puresky_1k.hdr` | 1.190.247 | 1024 × 512, hele bol | Greg Zaal, Dimitrios Savva, Jarod Guest |

Downloadadressen hebben de vorm `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/<naam>/<bestand>` en `https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/<bestand>`.

Niet gedownload: grastextuur en bladeren (blijven in code getekend), trottoir- en terrastegels (blijven in code getekend; geen passende Nederlandse 30 × 30-tegel bij Poly Haven).

## Afgeleide bestanden (versie 3, 06-12-2026)

Gemaakt met ImageMagick 7.1.2 op deze Mac uit de originelen hierboven; geen nieuwe downloads, licentie blijft CC0. Texturen: WebP kwaliteit 80 (normal maps 92), methode 6. Lucht: verkleind naar 512 × 256, Radiance .hdr. Posters: eigen render van de woning met de getekende texturen (`?getekend=1&kaal=1`), WebP kwaliteit 50.

| Bestand | Bytes | Gebruikt door |
|---|---|---|
| `klein/belfast_sunset_puresky_512.hdr` | 338823 | telefoon |
| `klein/brick_wall_001_diffuse_1k.webp` | 152914 | desktop |
| `klein/brick_wall_001_diffuse_512.webp` | 43368 | telefoon |
| `klein/brick_wall_001_nor_gl_512.webp` | 101944 | telefoon |
| `klein/brick_wall_001_rough_1k.webp` | 39026 | desktop |
| `klein/brick_wall_001_rough_512.webp` | 11568 | telefoon |
| `klein/floor_klinkers_01_diff_1k.webp` | 359868 | desktop |
| `klein/floor_klinkers_01_diff_512.webp` | 90592 | telefoon |
| `klein/floor_klinkers_01_nor_gl_1k.webp` | 382654 | desktop |
| `klein/floor_klinkers_01_nor_gl_512.webp` | 108086 | telefoon |
| `klein/floor_klinkers_01_rough_1k.webp` | 154812 | desktop |
| `klein/floor_klinkers_01_rough_512.webp` | 43478 | telefoon |
| `klein/grey_roof_tiles_diff_1k.webp` | 177172 | desktop |
| `klein/grey_roof_tiles_diff_512.webp` | 55868 | telefoon |
| `klein/grey_roof_tiles_nor_gl_1k.webp` | 176360 | desktop |
| `klein/grey_roof_tiles_nor_gl_512.webp` | 55306 | telefoon |
| `klein/grey_roof_tiles_rough_1k.webp` | 51236 | desktop |
| `klein/grey_roof_tiles_rough_512.webp` | 13946 | telefoon |
| `poster-desktop.webp` | 46834 | laadscherm desktop |
| `poster-telefoon.webp` | 20676 | laadscherm telefoon |

Telefoon laadt de `_512`-bestanden (samen 862.979 bytes met de lucht), desktop de `_1k.webp`-bestanden plus `brick_wall_001_nor_gl_1k.jpg` (de WebP-versie daarvan was groter en is weggelaten) en `belfast_sunset_puresky_1k.hdr`.
