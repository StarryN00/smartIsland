/** 书法在门户下的地址前缀。Link 和 redirect 会自动加上；图片、fetch、普通 <a> 要自己用 url() 加 */
export const BASE = '/play/calligraphy'
export const url = (path: string) => BASE + path
