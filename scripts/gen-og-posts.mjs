/**
 * Renders each Writing entry's banner into the link preview card that
 * LinkedIn, X and Slack show when the post is shared.
 *
 *   node scripts/gen-og-posts.mjs
 *
 * Writes images/og.png beside every images/banner.svg. Point the entry at
 * it with `ogImage: ./images/og.png` in its frontmatter; entries without
 * one fall back to public/og-default.png.
 *
 * Social platforms reject SVG for og:image, so the banner has to be
 * rasterised. 1200x630 is the size they all crop from. The 720x360 banner
 * is scaled to 630 tall (1260 wide) and 30px trimmed from each side,
 * which only touches the blank margin: every cover keeps its content
 * inside x=118..612.
 *
 * Run it locally, not in CI. The covers set their type in Georgia, which
 * librsvg resolves through fontconfig. This machine maps Georgia to
 * Gelasio, a metric-compatible clone, so the line lengths match what a
 * browser draws. A CI runner has neither, falls back to a wider serif, and
 * labels can overrun their panels. The check below refuses to run without
 * a match for that reason.
 */
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = 'src/content/writing';
const W = 1200;
const H = 630;

let family = '';
try {
	family = execFileSync('fc-match', ['-f', '%{family}', 'Georgia']).toString();
} catch {
	// fc-match missing: treated as no match below.
}
if (!/georgia|gelasio/i.test(family)) {
	console.error(`Georgia resolves to "${family || 'nothing'}", not Georgia or Gelasio.`);
	console.error('Banner text would render in a different serif. Install Gelasio and rerun.');
	process.exit(1);
}

const exists = (p) => stat(p).then(() => true, () => false);

for (const entry of (await readdir(ROOT)).sort()) {
	const banner = join(ROOT, entry, 'images', 'banner.svg');
	if (!(await exists(banner))) continue;

	const out = join(ROOT, entry, 'images', 'og.png');
	// density 216 renders the 720px canvas at 2160px, so the downscale to
	// 1260 stays sharp. The ground is opaque, so no alpha channel is kept.
	const png = await sharp(banner, { density: 216 })
		.resize(W, H, { fit: 'cover', position: 'centre' })
		.flatten({ background: '#eef2f6' })
		.png({ compressionLevel: 9 })
		.toFile(out);

	if (png.width !== W || png.height !== H) {
		console.error(`  ${out}: WRONG SIZE ${png.width}x${png.height}, platforms expect ${W}x${H}`);
		process.exit(1);
	}
	console.log(`  ${out}  ${png.width}x${png.height}  ${(png.size / 1024).toFixed(0)} KB`);
}
