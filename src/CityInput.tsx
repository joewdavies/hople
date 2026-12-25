import {
  Anchor,
  Combobox,
  Group,
  Stack,
  Text,
  TextInput,
  useCombobox,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  announce,
  OnScreenKeyboard,
  useFocusOnKey,
  useLanguage,
} from '@joewdavies/minigame-kit';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { game } from './game';
import type { Cities } from './lib/cities';
import { normalize } from './lib/normalize';
import { suggest, variants, type City } from './lib/rules';
import './input.css';

// Intl.DisplayNames does not know the EU's code for Greece.
const REGION_CODES: Record<string, string> = { EL: 'GR' };

const issueUrl = (name: string) =>
  `${game.repoUrl}/issues/new?${new URLSearchParams({
    title: `Missing city: ${name}`,
    body: `I typed “${name}” and it was not found.`,
  })}`;

export function CityInput({
  cities,
  tried,
  onCity,
  onName,
  touch,
  first,
  children,
}: {
  /** Null while the cities are loading: nothing can be sent yet. */
  cities: Cities | null;
  /** Marked in the suggestions: picking one again costs nothing. */
  tried: ReadonlySet<City['id']>;
  /** A suggestion was picked. */
  onCity: (city: City) => string | undefined;
  /** A known name was typed and sent as it is. */
  onName: (name: string) => string | undefined;
  /** A phone: our own keyboard, with `children` beside the input. */
  touch: boolean;
  /** Nothing guessed yet: a phone says what may be typed. */
  first: boolean;
  children?: ReactNode;
}) {
  const { t, language } = useLanguage();
  const [value, setValue] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const chips = useRef<HTMLDivElement>(null);
  useFocusOnKey('/', input);
  const combobox = useCombobox();
  /** The phone's own keyboard was asked for, for other scripts. */
  const [system, setSystem] = useState(false);
  const ours = touch && !system;
  /** Shown in place of the suggestions until the next keystroke. */
  const [message, setMessage] = useState('');
  /** The name sent is unknown: the suggestions are offered instead. */
  const [unsure, setUnsure] = useState(false);
  /** The name sent was not found. */
  const [missing, setMissing] = useState('');
  /** A name sent is waiting for its file. */
  const [pending, setPending] = useState(false);
  /** Files merged: the same index then holds more. */
  const [version, setVersion] = useState(0);
  const index = cities?.index;
  const options = useMemo(
    () => (index ? suggest(index, value) : []),
    [index, value, version],
  );
  // What is being typed, so that an answer for something else never acts.
  const turn = useRef(0);
  const busy = useRef(-1);
  // Gone with the round.
  useEffect(() => () => void turn.current++, []);
  // The newest one: a name may be sent after waiting.
  const sendName = useRef(onName);
  sendName.current = onName;

  /** After a file arrived: the list has changed under any highlight. */
  const merged = () => {
    setVersion(cities!.version);
    combobox.resetSelectedOption();
  };

  useEffect(() => {
    // A failure is silent here: sending the name asks again, and says so.
    cities?.load(normalize(value))?.then(merged, () => {});
  }, [cities, value]);
  const countries = useMemo(
    () => new Intl.DisplayNames([language], { type: 'region' }),
    [language],
  );

  const country = (cc: string) => {
    const code = REGION_CODES[cc] ?? cc;
    // `of` throws on anything but a region code.
    return /^[A-Z]{2}$/.test(code) ? `, ${countries.of(code)}` : '';
  };

  const sent = () => {
    turn.current++;
    setPending(false);
    setValue('');
    setUnsure(false);
    combobox.closeDropdown();
    combobox.resetSelectedOption();
  };

  /** A phone has no room for toasts: they would cover the keys. */
  const say = (text?: string) => {
    if (!text) return;
    if (touch) setMessage(text);
    else notifications.show({ color: 'red', message: text });
  };

  const change = (next: string) => {
    turn.current++;
    setValue(next);
    setPending(false);
    setMissing('');
    setMessage('');
    setUnsure(false);
    // New suggestions start at the best match.
    chips.current?.scrollTo(0, 0);
    combobox.openDropdown();
    combobox.resetSelectedOption();
  };

  const submit = async () => {
    const name = value.trim();
    const mine = turn.current;
    if (!cities || !name || busy.current === mine) return;
    busy.current = mine;
    setMessage('');
    const stale = () => mine !== turn.current;
    const key = normalize(name);
    try {
      // Never decided before the file for the name is here.
      const file = cities.load(key);
      if (file) {
        setPending(true);
        await file;
        if (stale()) return;
        merged();
      }
      // A close match is never sent for the player: they pick one, or none.
      if (!cities.index.byKey.has(key)) {
        // A slip in the first letters points at another file.
        const others = variants(key).flatMap((v) => cities.load(v) ?? []);
        let failed = false;
        if (others.length) {
          setPending(true);
          const results = await Promise.allSettled(others);
          if (stale()) return;
          failed = results.some((r) => r.status === 'rejected');
          merged();
        }
        if (suggest(cities.index, name).length) {
          setUnsure(true);
          combobox.openDropdown();
          if (!touch) announce(t('Did you mean…?'));
        } else if (failed) say(t('Could not load the cities.'));
        else {
          setMissing(name);
          sent();
        }
        return;
      }
      say(sendName.current(name));
      sent();
    } catch {
      if (!stale()) say(t('Could not load the cities.'));
    } finally {
      if (busy.current === mine) busy.current = -1;
      if (!stale()) setPending(false);
    }
  };

  /** Our keyboard types at the caret, as a real one does. */
  function type(text: string, erase = 0) {
    const element = input.current!;
    element.focus();
    let start = element.selectionStart ?? value.length;
    const end = element.selectionEnd ?? start;
    if (start === end) start = Math.max(0, start - erase);
    flushSync(() => change(value.slice(0, start) + text + value.slice(end)));
    element.setSelectionRange(start + text.length, start + text.length);
  }

  function askSystemKeyboard() {
    // Focused anew: a phone only opens its keyboard on focus.
    input.current!.blur();
    flushSync(() => setSystem(true));
    input.current!.focus();
  }

  const note = pending ? (
    t('Loading cities…')
  ) : missing ? (
    <>
      {t('We couldn’t find that one.')}{' '}
      <Anchor
        inherit
        underline="always"
        href={issueUrl(missing)}
        target="_blank"
        rel="noopener noreferrer"
      >
        {t('Tell us it’s missing')}
      </Anchor>
    </>
  ) : null;

  const list = (
    <Combobox.Options
      ref={chips}
      aria-label={t('City')}
      aria-orientation={touch ? 'horizontal' : undefined}
      hidden={options.length === 0}
    >
      {options.map((city) => (
        <Combobox.Option
          key={city.id}
          value={String(city.id)}
          // Not `disabled`: picking it says why nothing happens.
          aria-disabled={tried.has(city.id) || undefined}
        >
          {city.name}
          <Text span size="sm" c="dimmed">
            {city.region && `, ${city.region}`}
            {country(city.cc)}
            {tried.has(city.id) && ` · ${t('already tried')}`}
          </Text>
        </Combobox.Option>
      ))}
    </Combobox.Options>
  );

  const field = (
    <Combobox.Target
      aria-expanded={combobox.dropdownOpened && options.length > 0}
    >
      <TextInput
        ref={input}
        w="100%"
        size="md"
        role="combobox"
        aria-autocomplete="list"
        aria-label={t('City')}
        placeholder={t(cities ? 'Type any city or town' : 'Loading cities…')}
        value={value}
        inputMode={touch ? (system ? 'text' : 'none') : undefined}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        onChange={(event) => change(event.currentTarget.value)}
        onFocus={() => combobox.openDropdown()}
        onBlur={() => {
          combobox.closeDropdown();
          setSystem(false);
        }}
        onKeyDown={(event) => {
          // With a suggestion highlighted, Enter picks it instead.
          if (
            event.key !== 'Enter' ||
            event.nativeEvent.isComposing ||
            combobox.getSelectedOptionIndex() !== -1
          )
            return;
          event.preventDefault();
          submit();
        }}
      />
    </Combobox.Target>
  );

  return (
    <Combobox
      store={combobox}
      // Upwards: the on-screen keyboard is below.
      position="top"
      middlewares={{ flip: false, shift: true }}
      onOptionSubmit={(id) => {
        const city = options.find((c) => String(c.id) === id);
        if (city) say(onCity(city));
        sent();
      }}
    >
      {touch ? (
        <Stack w="100%" gap={4}>
          {/* Always there, so that typing never moves the map. */}
          <div className="hople-strip">
            {first && !value && !note && !message && (
              <Text size="sm" c="dimmed" lh={1.3} w="100%" ta="center">
                {t('Any city in the circle works, not just capitals.')}
              </Text>
            )}
            <Text
              size="sm"
              c="red"
              role="status"
              // The longer note may wrap in the strip's two lines.
              flex={note ? '0 1 auto' : 'none'}
              lh={1.3}
              me={unsure ? 'xs' : 0}
            >
              {note ?? (unsure ? t('Did you mean…?') : message)}
            </Text>
            {list}
          </div>
          <Group gap={4} wrap="nowrap">
            {field}
            {children}
          </Group>
          {ours && (
            <OnScreenKeyboard
              haptics
              onKey={(key) => type(key)}
              onBackspace={() => type('', 1)}
              onEnter={() =>
                combobox.getSelectedOptionIndex() === -1
                  ? submit()
                  : combobox.clickSelectedOption()
              }
              onSystemKeyboard={askSystemKeyboard}
            />
          )}
        </Stack>
      ) : (
        <>
          <div>
            {field}
            {/* After the input, so that Tab reaches the link. */}
            <Text size="sm" c="red" role="status">
              {note}
            </Text>
          </div>
          <Combobox.Dropdown hidden={options.length === 0}>
            {unsure && <Combobox.Header>{t('Did you mean…?')}</Combobox.Header>}
            {list}
          </Combobox.Dropdown>
        </>
      )}
    </Combobox>
  );
}
