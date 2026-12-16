/** Presentation-only theme tokens. No clinical status or decision logic. */
export type HexColor = `#${string}`;
export interface WorkspaceTheme {
  surface: HexColor;
  canvas: HexColor;
  ink: HexColor;
  muted: HexColor;
  border: HexColor;
  primary: HexColor;
  primaryHover: HexColor;
  focus: HexColor;
}
export const workspaceTheme = {
  surface: '#ffffff', canvas: '#f5f7fb', ink: '#162d49',
  muted: '#465c73', border: '#cbd8e5', primary: '#1259a5',
  primaryHover: '#104782', focus: '#174d91',
} as const satisfies WorkspaceTheme;
