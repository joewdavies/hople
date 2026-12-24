import { Combobox, Text, TextInput, useCombobox } from '@mantine/core';
import { useFocusOnKey, useLanguage } from '@joewdavies/minigame-kit';
import { useMemo, useRef, useState } from 'react';
import { suggest, type City, type CityIndex } from './lib/rules';

export function CityInput({
  index,
  onCity,
  onName,
}: {
  /** Null while the cities are loading: nothing can be sent yet. */
  index: CityIndex | null;
  /** A suggestion was picked. */
  onCity: (city: City) => void;
  /** A name was typed and sent as it is. */
  onName: (name: string) => void;
}) {
  const { t, language } = useLanguage();
  const [value, setValue] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useFocusOnKey('/', input);
  const combobox = useCombobox();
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
    combobox.closeDropdown();
    combobox.resetSelectedOption();
  };

  return (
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
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          onChange={(event) => {
            setValue(event.currentTarget.value);
            combobox.openDropdown();
            combobox.resetSelectedOption();
          }}
          onFocus={() => combobox.openDropdown()}
          onBlur={() => combobox.closeDropdown()}
          onKeyDown={(event) => {
            // With a suggestion highlighted, Enter picks it instead.
            if (
              event.key !== 'Enter' ||
              event.nativeEvent.isComposing ||
              combobox.getSelectedOptionIndex() !== -1 ||
              !index ||
              !value.trim()
            )
              return;
            event.preventDefault();
            onName(value);
            sent();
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
}
