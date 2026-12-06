declare module 'virtual:photos' {
  const data: {
    manifest: Record<string, { title: string; files: string[] }>;
    credits: Record<string, { author: string; source: string; license: string; page: string }>;
  };
  export default data;
}
