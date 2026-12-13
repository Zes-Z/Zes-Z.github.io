import { LANGUAGES, type Language } from '../types';

// 构建和浏览器端共用的路由逻辑，不引入头像、简历等静态资源映射。
export function basePath(): string {
  return import.meta.env.BASE_URL.replace(/\/$/, '');
}

/** 只替换路径开头的语言，保留部署子目录、查询参数和锚点。 */
export function localizePath(pathname: string, targetLang: Language): string {
  const base = basePath();
  const withoutBase = base && (pathname === base || pathname.startsWith(`${base}/`))
    ? pathname.slice(base.length)
    : pathname;
  const suffixAt = withoutBase.search(/[?#]/);
  const pathOnly = suffixAt < 0 ? withoutBase : withoutBase.slice(0, suffixAt);
  const suffix = suffixAt < 0 ? '' : withoutBase.slice(suffixAt);
  const segments = pathOnly.split('/').filter(Boolean);
  const currentLang = segments[0]?.replace(/\.html$/, '');
  if (LANGUAGES.some((lang) => lang === currentLang)) segments.shift();

  return `${base}/${targetLang}${segments.length ? `/${segments.join('/')}` : ''}${suffix}`;
}
