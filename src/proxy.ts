import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';

const intlProxy = createMiddleware(routing);

export default intlProxy;
export const proxy = intlProxy;

export const config = {
  // Match all internationalized pathnames while excluding API routes and static assets
  matcher: ['/', '/(en|ne)/:path*'],
};
