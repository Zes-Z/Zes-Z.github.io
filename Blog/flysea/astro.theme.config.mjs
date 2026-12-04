import { defineConfig } from 'astro/config';
const [owner, repo] = (process.env.GITHUB_REPOSITORY ?? '').split('/');
const base = process.env.ASTRO_BASE ?? (repo && repo.toLowerCase() !== `${owner?.toLowerCase()}.github.io` ? `/${repo}/` : '/');
export default defineConfig({ site: 'https://zes-z.github.io', base, build: { format: 'file' } });
