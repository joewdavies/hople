import {
  Combobox,
  Group,
  Stack,
  Text,
  TextInput,
  useCombobox,
} from '@mantine/core';
import {
  OnScreenKeyboard,
  useFocusOnKey,
  useLanguage,
} from '@joewdavies/minigame-kit';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { suggest, type City, type CityIndex } from './lib/rules';
import './input.css';

export function CityInput({
  index,
  onCity,
  onName,
  touch,
  children,
}: {
  /** Null while the cities are loading: nothing can be sent yet. */
  index: CityIndex | null;
  /** A suggestion was picked. */
  onCity: (city: City) => void;
  /** A name was typed and sent as it is. */
  onName: (name: string) => void;
  /** A phone: our own keyboard, with `children` beside the input. */
  touch: boolean;
  children?: ReactNode;
}) {
  const { t, language } = useLanguage();
  const [value, setValue] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useFocusOnKey('/', input);
  const combobox = useCombobox();
  /** The phone's own keyboard was asked for, for other scripts. */
  const [system, setSystem] = useState(false);
  const ours = touch && !system;
  const found = useMemo(
    () => (index ? suggest(index, value) : []),
    [index, value],
  );
  // Fewer above our keyboard, to leave the map its room.
  const options = ours ? found.slice(0, 3) : found;
  const countries = useMemo(
    () => new Intl.DisplayNames([language], { type: 'region' }),
    [language],
  );

  const sent = () => {
    setValue('');
    combobox.closeDropdown();
    combobox.resetSelectedOption();
  };

  const change = (next: string) => {
    setValue(next);
    combobox.openDropdown();
    combobox.resetSelectedOption();
  };

  const submit = () => {
    if (!index || !value.trim()) return;
    onName(value);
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

  const combo = (
    <Combobox
      store={combobox}
      // Upwards: the on-screen keyboard is below.
      position="top"
      middlewares={{ flip: false, shift: true }}
      onOptionSubmit={(id) => {
        const city = options.find((c) => String(c.id) === id);
        if (city) onCity(city);
        sent();
      }}
    >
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
      <Combobox.Dropdown hidden={options.length === 0}>
        <Combobox.Options aria-label={t('City')}>
          {options.map((city) => (
            <Combobox.Option key={city.id} value={String(city.id)}>
              {city.name}
              <Text span size="sm" c="dimmed">
                {index!.ambiguous.has(`${city.name}|${city.cc}`) &&
                  city.region &&
                  `, ${city.region}`}
                , {countries.of(city.cc) ?? city.cc}
              </Text>
            </Combobox.Option>
          ))}
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  );

  if (!touch) return combo;
  return (
    <Stack w="100%" gap={4}>
      {/* Room for the suggestions, so that they cover nothing. */}
      {ours && combobox.dropdownOpened && options.length > 0 && (
        <div className="hople-suggestions" />
      )}
      <Group gap={4} wrap="nowrap">
        {combo}
        {children}
      </Group>
      {ours && (
        <OnScreenKeyboard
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
  );
}
