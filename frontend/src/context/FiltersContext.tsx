import React, { createContext, useContext } from "react";
import { Company, FiscalYear } from "../types/api";

export interface FiltersContextValue {
  globalFyLabel: string;
  setGlobalFyLabel: React.Dispatch<React.SetStateAction<string>>;
  globalSubId: string;
  setGlobalSubId: React.Dispatch<React.SetStateAction<string>>;
  fiscalYears: FiscalYear[];
  subsidiaries: Company[];
}

const FiltersContext = createContext<FiltersContextValue | null>(null);

export const FiltersProvider: React.FC<{
  value: FiltersContextValue;
  children: React.ReactNode;
}> = ({ value, children }) => (
  <FiltersContext.Provider value={value}>{children}</FiltersContext.Provider>
);

export function useFilters(): FiltersContextValue {
  const ctx = useContext(FiltersContext);
  if (!ctx) {
    throw new Error("useFilters must be used inside FiltersProvider");
  }
  return ctx;
}
