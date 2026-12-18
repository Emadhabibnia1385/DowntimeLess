// Nasim's icons, inline so that no bundler plugin and no icon font is needed. Six are Solar's
// (linear set, 480 Design, CC BY 4.0); THIRD-PARTY-NOTICES.md says where the others come from. Decorative: the control around an icon carries the name.
import { type IconProps, Svg } from './chromeIcons';

export { MoonIcon, OfflineIcon, SunIcon } from './chromeIcons';

export function BackIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
        d="m15 5l-6 7l6 7"
      />
    </Svg>
  );
}

// The chevron that points to the end of a line, the mirror of `BackIcon`; a part that follows the reading
// direction adds `rtl:rotate-180` to both.
export function ForwardIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
        d="m9 5l6 7l-6 7"
      />
    </Svg>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <g stroke="currentColor" strokeWidth={1.5}>
        <circle cx={12} cy={12} r={10} />
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="m8.5 12.5l2 2l5-5"
        />
      </g>
    </Svg>
  );
}

// A tick with no circle, for a box that is already the frame (a filter's checkbox).
export function TickIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2.5}
        d="m5 12.5l4.5 4.5L19 7.5"
      />
    </Svg>
  );
}

export function PencilIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.75}
        d="M4 20h4L18.5 9.5a2.83 2.83 0 0 0-4-4L4 16v4Zm9.5-13.5l4 4"
      />
    </Svg>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <g stroke="currentColor" strokeWidth={1.5}>
        <path d="M6 11c0-2.828 0-4.243.879-5.121C7.757 5 9.172 5 12 5h3c2.828 0 4.243 0 5.121.879C21 6.757 21 8.172 21 11v5c0 2.828 0 4.243-.879 5.121C19.243 22 17.828 22 15 22h-3c-2.828 0-4.243 0-5.121-.879C6 20.243 6 18.828 6 16z" />
        <path d="M6 19a3 3 0 0 1-3-3v-6c0-3.771 0-5.657 1.172-6.828S7.229 2 11 2h4a3 3 0 0 1 3 3" />
      </g>
    </Svg>
  );
}

export function EmptyIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth={1.5}
        d="m15.578 3.382l2 1.05c2.151 1.129 3.227 1.693 3.825 2.708C22 8.154 22 9.417 22 11.942v.117c0 2.524 0 3.787-.597 4.801c-.598 1.015-1.674 1.58-3.825 2.709l-2 1.049C13.822 21.539 12.944 22 12 22s-1.822-.46-3.578-1.382l-2-1.05c-2.151-1.129-3.227-1.693-3.825-2.708C2 15.846 2 14.583 2 12.06v-.117c0-2.525 0-3.788.597-4.802c.598-1.015 1.674-1.58 3.825-2.708l2-1.05C10.178 2.461 11.056 2 12 2s1.822.46 3.578 1.382ZM21 7.5L12 12m0 0L3 7.5m9 4.5v9.5"
      />
    </Svg>
  );
}

export function ErrorIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        stroke="currentColor"
        strokeWidth={1.5}
        d="M5.312 10.762C8.23 5.587 9.689 3 12 3s3.77 2.587 6.688 7.762l.364.644c2.425 4.3 3.638 6.45 2.542 8.022S17.786 21 12.364 21h-.728c-5.422 0-8.134 0-9.23-1.572s.117-3.722 2.542-8.022z"
      />
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth={1.5}
        d="M12 8v5"
      />
      <circle cx={12} cy={16} r={1} fill="currentColor" />
    </Svg>
  );
}

export function SendIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
        d="M12 20V4m0 0l6 6m-6-6l-6 6"
      />
    </Svg>
  );
}

export function InfoIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <g stroke="currentColor" strokeLinecap="round" strokeWidth={1.5}>
        <circle cx={12} cy={12} r={10} />
        <path d="M12 11v5" />
      </g>
      <circle cx={12} cy={8} r={1} fill="currentColor" />
    </Svg>
  );
}

export function DangerIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
        d="M8 3h8l5 5v8l-5 5H8l-5-5V8zM9.5 9.5l5 5M14.5 9.5l-5 5"
      />
    </Svg>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
        d="m6 9l6 6l6-6"
      />
    </Svg>
  );
}

export function MenuIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth={1.5}
        d="M4 6h16M4 12h16M4 18h16"
      />
    </Svg>
  );
}

export function NeutralIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <g stroke="currentColor" strokeLinecap="round" strokeWidth={1.5}>
        <circle cx={12} cy={12} r={10} />
        <path d="M8 12h8" />
      </g>
    </Svg>
  );
}

// Six dots, drawn here (not from the Solar set): the grip that says a row can be dragged.
export function GripIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <g fill="currentColor">
        <circle cx={9} cy={6} r={1.5} />
        <circle cx={15} cy={6} r={1.5} />
        <circle cx={9} cy={12} r={1.5} />
        <circle cx={15} cy={12} r={1.5} />
        <circle cx={9} cy={18} r={1.5} />
        <circle cx={15} cy={18} r={1.5} />
      </g>
    </Svg>
  );
}

// Drawn here too, plain strokes in the same weight: the controls of a list's toolbar and rows.
export function MoreIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <g fill="currentColor">
        <circle cx={12} cy={5} r={1.6} />
        <circle cx={12} cy={12} r={1.6} />
        <circle cx={12} cy={19} r={1.6} />
      </g>
    </Svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth={1.5}
        d="M6 6l12 12M18 6L6 18"
      />
    </Svg>
  );
}

export function RefreshIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
        d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5"
      />
    </Svg>
  );
}

export function FilterIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
        d="M4 5h16l-6 7.5V19l-4-2v-4.5z"
      />
    </Svg>
  );
}

export function SortIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth={1.5}
        d="M4 7h16M7 12h10M10 17h4"
      />
    </Svg>
  );
}

export function ColumnsIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <g stroke="currentColor" strokeLinecap="round" strokeWidth={1.5}>
        <rect x={3} y={4} width={18} height={16} rx={2} />
        <path d="M9 4v16M15 4v16" />
      </g>
    </Svg>
  );
}

export function EyeIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <g
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
      >
        <path d="M2.5 12S6 5 12 5s9.5 7 9.5 7S18 19 12 19S2.5 12 2.5 12Z" />
        <circle cx={12} cy={12} r={3} />
      </g>
    </Svg>
  );
}

export function EyeOffIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <g
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
      >
        <path d="M2.5 12S6 5 12 5s9.5 7 9.5 7S18 19 12 19S2.5 12 2.5 12Z" />
        <circle cx={12} cy={12} r={3} />
        <path d="M4 4l16 16" />
      </g>
    </Svg>
  );
}

export function ZoomInIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <g stroke="currentColor" strokeLinecap="round" strokeWidth={1.5}>
        <circle cx={11} cy={11} r={7} />
        <path d="m20 20l-4-4M11 8v6M8 11h6" />
      </g>
    </Svg>
  );
}

export function ZoomOutIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <g stroke="currentColor" strokeLinecap="round" strokeWidth={1.5}>
        <circle cx={11} cy={11} r={7} />
        <path d="m20 20l-4-4M8 11h6" />
      </g>
    </Svg>
  );
}

export function RotateIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
        d="M20 12a8 8 0 1 1-2.5-5.8M20 4v4.5h-4.5"
      />
    </Svg>
  );
}

// Four corners drawn inwards: show the whole picture again.
export function FitIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
        d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4"
      />
    </Svg>
  );
}

export function DownloadIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
        d="M12 4v11m0 0l-4-4m4 4l4-4M5 19h14"
      />
    </Svg>
  );
}

// Three arrows, drawn here (not from the Solar set): a rise, a fall and a flat line, for `TrendChip`.
export function ArrowUpIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M12 19V5m0 0l-6 6m6-6l6 6"
      />
    </Svg>
  );
}

export function ArrowDownIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M12 5v14m0 0l6-6m-6 6l-6-6"
      />
    </Svg>
  );
}

export function FlatIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth={2}
        d="M5 12h14"
      />
    </Svg>
  );
}

// Two drawn here for FileField: a tray with an arrow out of it, and a page with a folded corner.
export function UploadIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
        d="M12 15V4m0 0L8 8m4-4l4 4M5 14v3a2 2 0 002 2h10a2 2 0 002-2v-3"
      />
    </Svg>
  );
}

export function FileIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
        d="M14 3H8a2 2 0 00-2 2v14a2 2 0 002 2h8a2 2 0 002-2V7l-4-4zm0 0v4h4"
      />
    </Svg>
  );
}

// Drawn here: ResultState's «pending», a clock whose hands say it is still running.
export function ClockIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <g stroke="currentColor" strokeLinecap="round" strokeWidth={1.5}>
        <circle cx={12} cy={12} r={10} />
        <path strokeLinejoin="round" d="M12 7v5l3 2" />
      </g>
    </Svg>
  );
}
