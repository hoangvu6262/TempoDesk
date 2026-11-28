import { Popover } from '@base-ui/react/popover'
import { IconPalette } from '@tabler/icons-react'
import { IconButton, useTheme, type ThemePreference } from '../ui'
import { PALETTES } from '../ui/theme/theme'
import './AppearancePopover.scss'

const MODES: readonly ThemePreference[] = ['light', 'dark', 'system']

export function AppearancePopover() {
  const { preference, setPreference, palette, setPalette } = useTheme()

  return (
    <Popover.Root>
      <Popover.Trigger
        render={
          <IconButton size="small" aria-label="Appearance" title="Appearance" />
        }
      >
        <IconPalette />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          align="end"
          sideOffset={8}
          className="td-appearance__positioner"
        >
          <Popover.Popup className="td-appearance">
            <Popover.Title className="td-appearance__title">
              Appearance
            </Popover.Title>
            <fieldset>
              <legend>Mode</legend>
              <div className="td-appearance__modes">
                {MODES.map((mode) => (
                  <label key={mode}>
                    <input
                      className="td-visually-hidden"
                      type="radio"
                      name="appearance-mode"
                      value={mode}
                      checked={preference === mode}
                      onChange={() => setPreference(mode)}
                    />
                    <span>{mode}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend>Color palette</legend>
              <div className="td-appearance__palettes">
                {PALETTES.map((option) => (
                  <label key={option}>
                    <input
                      className="td-visually-hidden"
                      type="radio"
                      name="appearance-palette"
                      value={option}
                      checked={palette === option}
                      onChange={() => setPalette(option)}
                    />
                    <span>
                      <span
                        className="td-appearance__swatch"
                        data-palette={option}
                        aria-hidden="true"
                      />
                      {option}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
