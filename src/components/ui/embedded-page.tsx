"use client";

import React, { createContext, useContext } from "react";

const EmbeddedPageContext = createContext(false);

/** Menandai isi sebagai halaman yang tampil di dalam halaman lain (mis. pintasan Beranda). */
export function EmbeddedPage({ children }: { children: React.ReactNode }) {
  return <EmbeddedPageContext.Provider value={true}>{children}</EmbeddedPageContext.Provider>;
}

export const useIsEmbeddedPage = () => useContext(EmbeddedPageContext);
