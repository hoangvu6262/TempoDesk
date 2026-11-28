import { Combobox } from '@base-ui/react/combobox'
import { Select as BaseSelect } from '@base-ui/react/select'
import { IconCheck, IconChevronDown, IconSearch } from '@tabler/icons-react'
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
} from 'react'
import './Select.scss'

export type SelectOption = {
  value: string
  label: string
  group?: string
  icon?: ReactNode
}

type SharedSelectProps = {
  options: readonly SelectOption[]
  value: string
  placeholder?: string
  onValueChange(value: string): void
}

export type SelectProps = SharedSelectProps &
  Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    'children' | 'onChange' | 'value'
  >

export function Select({
  options,
  value,
  placeholder = 'Select an option',
  onValueChange,
  className,
  ...triggerProps
}: SelectProps) {
  const selectedIcon = options.find((option) => option.value === value)?.icon
  return (
    <BaseSelect.Root
      items={options}
      value={value || null}
      onValueChange={(nextValue) => {
        if (nextValue !== null) onValueChange(nextValue)
      }}
    >
      <BaseSelect.Trigger
        {...triggerProps}
        className={['td-select__trigger', className].filter(Boolean).join(' ')}
      >
        {selectedIcon ? (
          <span className="td-select__label">
            {selectedIcon}
            <BaseSelect.Value placeholder={placeholder} />
          </span>
        ) : (
          <BaseSelect.Value placeholder={placeholder} />
        )}
        <BaseSelect.Icon className="td-select__icon">
          <IconChevronDown />
        </BaseSelect.Icon>
      </BaseSelect.Trigger>
      <BaseSelect.Portal>
        <BaseSelect.Positioner
          className="td-select__positioner"
          sideOffset={4}
          alignItemWithTrigger={false}
        >
          <BaseSelect.Popup className="td-select__popup">
            <BaseSelect.List className="td-select__list">
              {options.map((option) => (
                <BaseSelect.Item
                  className="td-select__item"
                  key={option.value}
                  value={option.value}
                >
                  <BaseSelect.ItemIndicator className="td-select__indicator">
                    <IconCheck />
                  </BaseSelect.ItemIndicator>
                  <BaseSelect.ItemText className="td-select__item-content">
                    {option.icon ? (
                      <span className="td-select__label">
                        {option.icon}
                        {option.label}
                      </span>
                    ) : (
                      option.label
                    )}
                  </BaseSelect.ItemText>
                </BaseSelect.Item>
              ))}
            </BaseSelect.List>
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  )
}

export type SearchSelectProps = SharedSelectProps &
  Omit<InputHTMLAttributes<HTMLInputElement>, 'children' | 'onChange' | 'value'>

export function SearchSelect({
  options,
  value,
  placeholder = 'Search and select',
  onValueChange,
  className,
  ...inputProps
}: SearchSelectProps) {
  const selectedOption =
    options.find((option) => option.value === value) ?? null

  return (
    <Combobox.Root
      items={options}
      value={selectedOption}
      itemToStringLabel={(option) => option.label}
      isItemEqualToValue={(option, selected) => option.value === selected.value}
      onValueChange={(option) => {
        if (option) onValueChange(option.value)
      }}
    >
      <Combobox.InputGroup
        className={['td-select__search-group', className]
          .filter(Boolean)
          .join(' ')}
      >
        <IconSearch className="td-select__search-icon" aria-hidden="true" />
        <Combobox.Input {...inputProps} placeholder={placeholder} />
        <Combobox.Trigger
          className="td-select__search-trigger"
          aria-label="Open options"
          disabled={inputProps.disabled}
        >
          <IconChevronDown />
        </Combobox.Trigger>
      </Combobox.InputGroup>
      <Combobox.Portal>
        <Combobox.Positioner className="td-select__positioner" sideOffset={4}>
          <Combobox.Popup className="td-select__popup">
            <Combobox.Empty className="td-select__empty">
              No options found.
            </Combobox.Empty>
            <Combobox.List className="td-select__list">
              {(option: SelectOption) => (
                <Combobox.Item
                  className="td-select__item"
                  key={option.value}
                  value={option}
                >
                  <Combobox.ItemIndicator className="td-select__indicator">
                    <IconCheck />
                  </Combobox.ItemIndicator>
                  <span className="td-select__item-content">
                    <span>{option.label}</span>
                    {option.group && <small>{option.group}</small>}
                  </span>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  )
}
