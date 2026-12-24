import {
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
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { normalize } from './lib/normalize';
import { suggest, type City, type CityIndex } from './lib/rules';
import './input.css';

export function CityInput({
  index,
  tried,
  onCity,
  onName,
  touch,
  children,
}: {
  /** Null while the cities are loading: nothing can be sent yet. */
  index: CityIndex | null;
  /** Marked in the suggestions: picking one again costs nothing. */
  tried: ReadonlySet<City['id']>;
  /** A suggestion was picked. */
  onCity: (city: City) => string | undefined;
  /** A name was typed and sent as it is. */
  onName: (name: string) => string | undefined;
  /** A phone: our own keyboard, with `children` beside the input. */
  touch: boolean;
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
  const options = useMemo(
    () => (index ? suggest(index, value) : []),
    [index, value],
  );
  const countries = useMemo(
    () => new Intl.DisplayNames([language], { type: 'region' }),
    [language],
  );

  const sent = () => {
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
    setValue(next);
    setMessage('');
    setUnsure(false);
    // New suggestions start at the best match.
    chips.current?.scrollTo(0, 0);
    combobox.openDropdown();
    combobox.resetSelectedOption();
  };

  const submit = () => {
    if (!index || !value.trim()) return;
    // A close match is never sent for the player: they pick one, or none.
    if (options.length && !index.byKey.has(normalize(value))) {
      setUnsure(true);
      combobox.openDropdown();
      if (!touch) announce(t('Did you mean…?'));
      return;
    }
    say(onName(value));
    sent();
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
            {index!.ambiguous.has(`${city.name}|${city.cc}`) &&
              city.region &&
              `, ${city.region}`}
            , {countries.of(city.cc) ?? city.cc}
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
        placeholder={t(index ? 'Type a city' : 'Loading cities…')}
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
            <Text
              size="sm"
              c="red"
              role="status"
              flex="none"
              me={unsure ? 'xs' : 0}
            >
              {unsure ? t('Did you mean…?') : message}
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
          {field}
          <Combobox.Dropdown hidden={options.length === 0}>
            {unsure && <Combobox.Header>{t('Did you mean…?')}</Combobox.Header>}
            {list}
          </Combobox.Dropdown>
        </>
      )}
    </Combobox>
  );
}
