import { v4Llms } from '@/lib/llms';
import { createDocsMcpRoute } from '@/lib/mcp';
import { v4Source } from '@/lib/source';

export const { GET, POST, DELETE } = createDocsMcpRoute('tiptap-docs-v4', v4Source, v4Llms);
