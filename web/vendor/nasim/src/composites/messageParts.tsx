import type { ReactNode } from 'react';
import { tv } from 'tailwind-variants';
import { ClockIcon, FileIcon } from '../icons';
import { t } from '../strings';
import { formatFileSize } from '../strings/digits';
import type { ChatTime } from './chatTime';
import { LtrText } from './LtrText';

/** A file sent with a message. */
export type ConversationAttachment = {
  /** The file's name, as sent: «receipt.pdf», «رسید.jpg». */
  name: string;
  /** A picture: drawn as a thumbnail from this address (a blob URL for one behind a sign-in). */
  thumbnail?: string;
  /** Where it opens or downloads, when `onOpenAttachment` is not given. */
  href?: string;
  /** In bytes, said beside a file's name. */
  size?: number;
};

/** One message, as the screen passes it: who wrote it is a direction, never a side. */
export type ConversationMessage = {
  id: string | number;
  /** `me`: the person at this screen (or their team); `them`: the other party; `system`: an event. */
  author: 'me' | 'them' | 'system';
  /** As typed; line breaks kept. Links, e-mail addresses and Latin ids in it read left to right. */
  text?: string;
  at: ChatTime;
  /** Who wrote it, shown over a run of their messages: an agent's name in a team, a customer's. */
  name?: string;
  attachments?: readonly ConversationAttachment[];
  /** Your own message still on its way, or refused: it says so, and a failed one offers a retry. */
  state?: 'sending' | 'failed';
};

const RTL_LETTER = /[֐-ࣿיִ-﷿ﹰ-﻿]/;

// A file name with no right-to-left letter is a Latin value: an island, so «.pdf» stays at its end.
function FileName({ name }: { name: string }) {
  return RTL_LETTER.test(name) ? (
    <bdi className="truncate">{name}</bdi>
  ) : (
    <LtrText truncate className="truncate">
      {name}
    </LtrText>
  );
}

// Links, addresses and ids made of Latin letters with digits or marks (SO-1042, #Ticket_1001): the
// bidi algorithm would scatter their pieces inside a Persian sentence.
const LATIN_RUN =
  /(https?:\/\/[^\s]+|[\w.+-]+@[\w-]+\.[\w.-]+|#?(?=[\w-]*[A-Za-z])(?=[\w-]*[\d_-])[A-Za-z0-9_-]{3,})/;

export function MessageText({ text }: { text: string }): ReactNode {
  return text.split(LATIN_RUN).map((piece, index) => {
    if (index % 2 === 0) return piece;
    // biome-ignore lint/suspicious/noArrayIndexKey: the pieces of one fixed text, in order
    const key = index;
    if (/^https?:\/\//.test(piece))
      return (
        <a
          key={key}
          href={piece}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2 break-all"
        >
          <LtrText>{piece}</LtrText>
        </a>
      );
    return <LtrText key={key}>{piece}</LtrText>;
  });
}

const tile = tv({
  slots: {
    photo:
      'block overflow-hidden rounded-xl bg-default outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus',
    image: 'h-44 w-full max-w-72 object-cover',
    // currentColor: the chip sits on either bubble, the accent one and the surface one.
    file: 'flex min-h-11 min-w-0 max-w-full items-center gap-2.5 rounded-xl bg-[color-mix(in_oklab,currentColor_10%,transparent)] px-3 py-2 text-start text-sm text-current no-underline outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus',
    fileIcon:
      'grid size-8 shrink-0 place-items-center rounded-lg bg-surface text-muted [&>svg]:size-4.5',
  },
});

type AttachmentProps = {
  attachment: ConversationAttachment;
  onOpen?: () => void;
};

export function Attachment({ attachment, onOpen }: AttachmentProps) {
  const slots = tile();
  const isPhoto = Boolean(attachment.thumbnail);
  const size = attachment.size ? formatFileSize(attachment.size) : '';
  const name = isPhoto
    ? t.conversation.photo(attachment.name)
    : t.conversation.file(attachment.name, size);
  const body = isPhoto ? (
    <img
      src={attachment.thumbnail}
      alt=""
      loading="lazy"
      decoding="async"
      className={slots.image()}
    />
  ) : (
    <>
      <span aria-hidden className={slots.fileIcon()}>
        <FileIcon />
      </span>
      <span className="flex min-w-0 flex-col">
        <FileName name={attachment.name} />
        {size ? <span className="text-xs">{size}</span> : null}
      </span>
    </>
  );
  const className = isPhoto ? slots.photo() : slots.file();
  if (onOpen)
    return (
      <button
        type="button"
        aria-label={name}
        onClick={onOpen}
        className={`${className} cursor-pointer`}
      >
        {body}
      </button>
    );
  if (attachment.href)
    return (
      <a
        href={attachment.href}
        aria-label={name}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
      >
        {body}
      </a>
    );
  return (
    <span
      role={isPhoto ? 'img' : undefined}
      aria-label={name}
      className={className}
    >
      {body}
    </span>
  );
}

export function SendingMark() {
  return <ClockIcon aria-hidden className="size-3.5" />;
}
