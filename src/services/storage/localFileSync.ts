export interface LocalFileHandleLike {
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<{
    write: (data: string) => Promise<void>;
    close: () => Promise<void>;
  }>;
}

interface FilePickerWindow extends Window {
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    types?: Array<{
      description?: string;
      accept: Record<string, string[]>;
    }>;
  }) => Promise<LocalFileHandleLike[]>;
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: Array<{
      description?: string;
      accept: Record<string, string[]>;
    }>;
  }) => Promise<LocalFileHandleLike>;
}

const JSON_FILE_TYPES = [
  {
    description: 'RoomSync 백업 JSON 파일',
    accept: { 'application/json': ['.json'] },
  },
];

export function isFileSystemAccessSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as FilePickerWindow;
  return typeof w.showOpenFilePicker === 'function' && typeof w.showSaveFilePicker === 'function';
}

export async function createAndBindLocalJsonFile(
  initialJson: string,
  suggestedName: string,
): Promise<{ handle: LocalFileHandleLike; lastModified: number }> {
  const w = window as FilePickerWindow;
  if (!w.showSaveFilePicker) {
    throw new Error('현재 브라우저는 로컬 파일 직접 연동을 지원하지 않습니다 (Chrome/Edge 권장).');
  }
  const handle = await w.showSaveFilePicker({
    suggestedName,
    types: JSON_FILE_TYPES,
  });
  await writeToBoundFile(handle, initialJson);
  const file = await handle.getFile();
  return { handle, lastModified: file.lastModified };
}

export async function openAndBindLocalJsonFile(): Promise<{
  handle: LocalFileHandleLike;
  text: string;
  lastModified: number;
}> {
  const w = window as FilePickerWindow;
  if (!w.showOpenFilePicker) {
    throw new Error('현재 브라우저는 로컬 파일 직접 연동을 지원하지 않습니다 (Chrome/Edge 권장).');
  }
  const [handle] = await w.showOpenFilePicker({
    multiple: false,
    types: JSON_FILE_TYPES,
  });
  const file = await handle.getFile();
  const text = await file.text();
  return { handle, text, lastModified: file.lastModified };
}

export async function writeToBoundFile(
  handle: LocalFileHandleLike,
  jsonContent: string,
): Promise<number> {
  const writable = await handle.createWritable();
  await writable.write(jsonContent);
  await writable.close();
  const file = await handle.getFile();
  return file.lastModified;
}

export async function readFromBoundFile(handle: LocalFileHandleLike): Promise<{
  text: string;
  lastModified: number;
  name: string;
}> {
  const file = await handle.getFile();
  return {
    text: await file.text(),
    lastModified: file.lastModified,
    name: handle.name,
  };
}
