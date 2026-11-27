import { invoke } from '@tauri-apps/api/core';

export async function exportMalXmlFile({ defaultFileName, xmlContent }) {
  const savedPath = await invoke('export_mal_xml', {
    defaultFileName,
    xmlContent,
  });

  if (!savedPath) {
    return { status: 'cancelled' };
  }

  return { status: 'saved', path: savedPath };
}
