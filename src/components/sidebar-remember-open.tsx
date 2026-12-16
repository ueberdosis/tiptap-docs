'use client';
// Which sidebar folders are open, for the whole visit. Fumadocs keeps this in the folder itself, so
// it is lost when a folder unmounts: on a tab or version change, between the phone drawer and the
// desktop sidebar, and when the folder around it closes. The parts share the remembered states and
// the folder keys, so they live in one file.
import { useTreeContext } from 'fumadocs-ui/contexts/tree';
import { createContext, use } from 'react';

/** `pathname` is the page the folder was opened or closed on. */
type RememberedFolder = { open: boolean; pathname: string };

// Only written in effects, so it stays empty on the server.
const remembered = new Map<string, RememberedFolder>();

/** The key of the folder around, empty at the top level. */
export const FolderKey = createContext('');

/** The key of a folder: its tab and the titles down to it, such as `latest-0/Features/Comments`. */
export function useChildKey(title: string) {
  const { root } = useTreeContext();
  return `${use(FolderKey) || root.$id}/${title}`;
}

/** The last state of the folder with this key. `undefined` if it was never seen. */
export function rememberedFolder(key: string): RememberedFolder | undefined {
  return remembered.get(key);
}

export function rememberFolder(key: string, folder: RememberedFolder) {
  remembered.set(key, folder);
}

/** Forgets the folders below `key`, also those that aren't mounted. */
export function forgetBelow(key: string) {
  for (const folder of remembered.keys()) {
    if (folder.startsWith(`${key}/`)) remembered.delete(folder);
  }
}
