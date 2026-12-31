/** SSR stub: the reports tab only needs the one tab-opening action. */
export const useAppStore = (selector: (state: unknown) => unknown) =>
  selector({ openWorkPanelTab: () => undefined });
