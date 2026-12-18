import type { ComponentProps } from 'react';

// The icons an app's chrome draws on every page (the theme toggle, the offline banner), apart from
// `icons.tsx` so a page with one field does not download the other thirty. `icons.tsx` re-exports them.
export type IconProps = ComponentProps<'svg'>;

export function Svg(props: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width="1.2em"
      height="1.2em"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...props}
    />
  );
}

export function SunIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <g stroke="currentColor" strokeLinecap="round" strokeWidth={1.5}>
        <circle cx={12} cy={12} r={4} />
        <path d="M12 2.5v2M12 19.5v2M4.7 4.7l1.4 1.4M17.9 17.9l1.4 1.4M2.5 12h2M19.5 12h2M4.7 19.3l1.4-1.4M17.9 6.1l1.4-1.4" />
      </g>
    </Svg>
  );
}

export function MoonIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
        d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"
      />
    </Svg>
  );
}

export function OfflineIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
        d="M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8a15 15 0 0 0-8.6-3.7M5 12.9a10 10 0 0 1 5-2.7M19 12.9a10 10 0 0 0-2.4-1.9M8.5 16.4a5 5 0 0 1 7 0M12 20h.01M2 2l20 20"
      />
    </Svg>
  );
}
