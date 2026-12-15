import { createImageRoute } from '@/lib/og-image';
import { v4Source } from '@/lib/source';

export const revalidate = false;

const route = createImageRoute(v4Source);

export const GET = route.GET;
export const generateStaticParams = route.generateStaticParams;
