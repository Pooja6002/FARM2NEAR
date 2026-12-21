import '@testing-library/jest-dom/vitest';
import i18n from '../i18n';
import enCommon from '../../public/locales/en/common.json';
import taCommon from '../../public/locales/ta/common.json';
import hiCommon from '../../public/locales/hi/common.json';

i18n.addResourceBundle('en', 'common', enCommon, true, true);
i18n.addResourceBundle('ta', 'common', taCommon, true, true);
i18n.addResourceBundle('hi', 'common', hiCommon, true, true);
