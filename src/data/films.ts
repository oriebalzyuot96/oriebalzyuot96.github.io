/* Films with a page of their own. Sites such as LinkedIn drop everything after "#" in a link, so a shared film needs a plain address. */
export const FILMS = [
  { slug: 'themes', video: 'themes-film', site: '',
    title: { en: 'Nine live website themes', ar: 'تسعة ثيمات منشورة' },
    text: { en: '3D scroll stories, glass UI and an Arabic-first admin template, filmed on the live sites.', ar: 'قصص ثلاثية الأبعاد وواجهات زجاجية وقالب لوحات تحكم عربي، مصوّرة من المواقع المنشورة.' },
    alt: 'work.filmAlt', more: { en: 'Open the themes', ar: 'افتح الثيمات' } },
  { slug: 'orcanix', video: 'orcanix-film', site: 'https://oriebalzyuot96.github.io/orcanix-site/',
    title: { en: 'Orcanix admin template', ar: 'أوركانيكس: قالب لوحات تحكم' },
    text: { en: '55 pages in light, dark and high contrast, in English and Arabic.', ar: '٥٥ صفحة بالوضع الفاتح والداكن والتباين العالي، بالعربية والإنجليزية.' },
    alt: 'orx.alt', more: { en: 'More themes', ar: 'ثيمات أخرى' } },
];
export type Film = (typeof FILMS)[number];
