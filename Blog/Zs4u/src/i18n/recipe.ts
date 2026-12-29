import type { Language } from '../types';

export const recipeLabels = {
  zh: {
    album: '料理相册', all: '全部', back: '返回料理相册', next: '下一道', empty: '还没有发布料理。',
    ingredients: '食材', method: '做法', note: '料理手记',
    less: '减少一人份', more: '增加一人份',
    hide: '隐藏步骤图', show: '显示步骤图', zoom: '放大或缩小步骤图',
  },
  en: {
    album: 'Recipes', all: 'All', back: 'Back to recipes', next: 'Next recipe', empty: 'No recipes yet.',
    ingredients: 'Ingredients', method: 'Method', note: 'Kitchen notes',
    less: 'Remove one serving', more: 'Add one serving',
    hide: 'Hide photos', show: 'Show photos', zoom: 'Toggle image size',
  },
  ja: {
    album: '料理一覧', all: 'すべて', back: '料理一覧に戻る', next: '次の一品', empty: 'まだ料理がありません。',
    ingredients: '材料', method: '作り方', note: '料理メモ',
    less: '1人分減らす', more: '1人分増やす',
    hide: '写真を隠す', show: '写真を表示', zoom: '写真を拡大・縮小',
  },
};

export function cookingTime(lang: Language, minutes: number) {
  return minutes + { zh: ' 分钟', en: ' min', ja: '分' }[lang];
}

export function servingSize(lang: Language, count: number) {
  return count + { zh: ' 人份', en: count === 1 ? ' serving' : ' servings', ja: '人分' }[lang];
}

export function quantity(lang: Language, n: number) {
  if (n === 0.5) return lang === 'zh' ? '半' : '½';
  return n.toLocaleString(lang, { maximumFractionDigits: 2 });
}
