import { createContext, use } from 'react';

/** Room the floating tab bar needs below a page. Zero on screens that have no bar. */
export const TAB_SPACE = 88;
export const TabSpaceContext = createContext(0);
export const useTabSpace = (): number => use(TabSpaceContext);
