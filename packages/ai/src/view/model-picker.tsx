'use client'
import { AnimateIcon, BrainIcon, GlobeIcon, ImageIcon, KeyIcon } from '@gedatou/cadenza-icons'
import type {
  ComboboxChangeEventDetails,
  SelectChangeEventDetails,
  ToggleChangeEventDetails,
} from '@gedatou/cadenza-ui'
import {
  Button,
  cn,
  Combobox,
  ComboboxCollection,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxPopup,
  ComboboxTrigger,
  ComboboxValue,
  dataAttr,
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
  Toggle,
} from '@gedatou/cadenza-ui'
import { useControllableState } from '@gedatou/cadenza-utils'
import type { ByokSnapshot } from '@tanstack/ai-client/byok'
import type { ReactElement, ReactNode } from 'react'
import { useMemo } from 'react'

import { modelRef } from '../catalog/catalog'
import { clampThinkingLevel, supportedThinkingLevels } from '../catalog/thinking'
import type { Catalog, Model, ThinkingLevel } from '../catalog/types'

/** The Combobox's own details, passed straight through — `item-press` in practice, `none` for programmatic changes. */
export type ModelPickerChangeEventDetails = ComboboxChangeEventDetails

export interface ModelPickerProps {
  catalog: Catalog
  /** A `provider/model` ref. */
  value?: string
  defaultValue?: string
  onValueChange: (ref: string, details: ModelPickerChangeEventDetails) => void
  /** With a snapshot, providers whose key is required but `empty` get `data-key-missing` on their heading. */
  byok?: ByokSnapshot
  disabledProviders?: readonly string[]
  /** Lands on the trigger button. */
  className?: string
}

interface ProviderGroup {
  value: string
  items: readonly string[]
}

function formatContext(tokens: number): string {
  return tokens >= 1_000_000
    ? `${Math.round(tokens / 100_000) / 10}M`
    : `${Math.round(tokens / 1000)}k`
}

/** A searchable, provider-grouped model list; the value is the model ref. */
export function ModelPicker({
  byok,
  catalog,
  className,
  defaultValue,
  disabledProviders,
  onValueChange,
  value,
}: ModelPickerProps): ReactElement {
  const groups = useMemo<ProviderGroup[]>(
    () =>
      catalog.providers.map(provider => ({
        value: provider.id,
        items: provider.models.map(modelRef),
      })),
    [catalog],
  )
  // Search matches id, name and provider; the haystack is precomputed per ref.
  const haystack = useMemo(
    () =>
      new Map(
        catalog.models.map(model => {
          const provider = catalog.getProvider(model.provider)
          return [
            modelRef(model),
            `${model.name} ${model.id} ${provider?.label ?? ''} ${model.provider}`.toLowerCase(),
          ]
        }),
      ),
    [catalog],
  )
  return (
    <Combobox<string>
      defaultValue={defaultValue}
      filter={(ref, query) => haystack.get(ref)?.includes(query.trim().toLowerCase()) === true}
      items={groups}
      value={value}
      onValueChange={(ref, details) => {
        // Single-select with the input inside the popup never clears; `null`
        // is only in the type.
        if (ref !== null) onValueChange(ref, details)
      }}
    >
      <ComboboxTrigger
        className={className}
        data-slot="model-picker"
        render={<Button size="sm" variant="outline" />}
      >
        <ComboboxValue>
          {(ref: string | null) => (ref === null ? null : (catalog.getModel(ref)?.name ?? ref))}
        </ComboboxValue>
      </ComboboxTrigger>
      <ComboboxPopup className="inline-80">
        <ComboboxInput aria-label="Search models" clearable={false} trigger={false} />
        <ComboboxEmpty />
        <ComboboxList>
          {(group: ProviderGroup) => {
            const provider = catalog.getProvider(group.value)
            const keyMissing =
              provider?.keyRequired === true && byok?.status[group.value]?.state === 'empty'
            return (
              <ComboboxGroup key={group.value} items={group.items}>
                <ComboboxGroupLabel
                  className="flex items-center gap-1"
                  data-key-missing={dataAttr(keyMissing)}
                >
                  {provider?.label ?? group.value}
                  {keyMissing && (
                    <KeyIcon animate aria-label="Key missing" className="block-3.5 inline-3.5" />
                  )}
                </ComboboxGroupLabel>
                <ComboboxCollection>
                  {(ref: string) => {
                    const model = catalog.getModel(ref)
                    return (
                      <AnimateIcon animateOnHover asChild>
                        <ComboboxItem
                          key={ref}
                          disabled={disabledProviders?.includes(group.value)}
                          value={ref}
                        >
                          <span className="flex-1 truncate">{model?.name ?? ref}</span>
                          {model?.reasoning === true && (
                            <BrainIcon aria-label="Reasoning" className="text-muted-foreground" />
                          )}
                          {model?.input.includes('image') === true && (
                            <ImageIcon aria-label="Vision" className="text-muted-foreground" />
                          )}
                          {model?.contextWindow !== undefined && (
                            <span
                              className="
                              text-xs text-muted-foreground tabular-nums
                            "
                            >
                              {formatContext(model.contextWindow)}
                            </span>
                          )}
                        </ComboboxItem>
                      </AnimateIcon>
                    )
                  }}
                </ComboboxCollection>
              </ComboboxGroup>
            )
          }}
        </ComboboxList>
      </ComboboxPopup>
    </Combobox>
  )
}

/** The Select's own details, passed straight through. */
export type ThinkingLevelPickerChangeEventDetails = SelectChangeEventDetails

export interface ThinkingLevelPickerProps {
  model?: Model
  value?: ThinkingLevel
  defaultValue?: ThinkingLevel
  onValueChange: (level: ThinkingLevel, details: ThinkingLevelPickerChangeEventDetails) => void
  /** Lands on the trigger button. */
  className?: string
}

/** The model's supported thinking levels; renders nothing when there is no choice to make. */
export function ThinkingLevelPicker({
  className,
  defaultValue,
  model,
  onValueChange,
  value,
}: ThinkingLevelPickerProps): ReactElement | null {
  const levels = supportedThinkingLevels(model)
  if (levels.length <= 1) return null
  return (
    <Select<ThinkingLevel>
      clearable={false}
      defaultValue={defaultValue}
      value={value}
      onValueChange={(level, details) => {
        if (level !== null) onValueChange(level, details)
      }}
    >
      <SelectTrigger
        aria-label="Thinking level"
        className={className}
        data-slot="thinking-level-picker"
        size="sm"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectPopup>
        {levels.map(level => (
          <SelectItem key={level} value={level}>
            {level}
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  )
}

/* -------------------------------------------------------------------------- */
/* ThinkingToggle                                                              */
/* -------------------------------------------------------------------------- */

/** The Toggle's own details, passed straight through. */
export type ThinkingToggleChangeEventDetails = ToggleChangeEventDetails

export interface ThinkingToggleProps {
  model?: Model
  value?: ThinkingLevel
  defaultValue?: ThinkingLevel
  /** The level switching on lands at, clamped to the model. Default `'high'`. */
  onLevel?: ThinkingLevel
  onValueChange: (level: ThinkingLevel, details: ThinkingToggleChangeEventDetails) => void
  /** The label — DeepSeek's reads 深度思考. */
  children: ReactNode
  /** Lands on the toggle. */
  className?: string
}

/**
 * The one-press deep-thinking switch, DeepSeek style: a pill that lights up
 * while thinking is on. Renders nothing for a model without reasoning; a model
 * that cannot switch thinking off (no `'off'` level) shows it pressed and
 * disabled. `data-thinking` mirrors the on state.
 */
export function ThinkingToggle({
  children,
  className,
  defaultValue,
  model,
  onLevel = 'high',
  onValueChange,
  value,
}: ThinkingToggleProps): ReactElement | null {
  const levels = supportedThinkingLevels(model)
  const [level, setLevel] = useControllableState({ value, defaultValue, fallback: 'off' })
  if (levels.length <= 1) return null
  const canOff = levels.includes('off')
  const on = level !== 'off'
  return (
    <AnimateIcon animateOnHover asChild>
      <Toggle
        data-slot="thinking-toggle"
        data-thinking={dataAttr(on)}
        pressed={on}
        disabled={!canOff}
        size="sm"
        variant="outline"
        className={cn(`
          gap-1.5 rounded-full
          data-pressed:border-primary/40 data-pressed:bg-primary/10
          data-pressed:text-primary
          data-pressed:hover:bg-primary/15
        `, className)}
        onPressedChange={(pressed, details) => {
          // Turning on lands at `onLevel` clamped to the model; a clamp that falls to `off` takes the model's strongest level instead.
          const clamped = clampThinkingLevel(model, onLevel)
          const next: ThinkingLevel = pressed
            ? clamped === 'off'
              ? levels[levels.length - 1]
              : clamped
            : 'off'
          setLevel(next)
          onValueChange(next, details)
        }}
      >
        <BrainIcon aria-hidden />
        {children}
      </Toggle>
    </AnimateIcon>
  )
}

/* -------------------------------------------------------------------------- */
/* SearchToggle                                                                */
/* -------------------------------------------------------------------------- */

/** The Toggle's own details, passed straight through. */
export type SearchToggleChangeEventDetails = ToggleChangeEventDetails

export interface SearchToggleProps {
  model?: Model
  value?: boolean
  defaultValue?: boolean
  onValueChange: (on: boolean, details: SearchToggleChangeEventDetails) => void
  /** The label — DeepSeek's reads 联网搜索. */
  children: ReactNode
  /** Lands on the toggle. */
  className?: string
}

/**
 * The one-press web-search switch, the same pill as `ThinkingToggle`. Renders
 * nothing for a model without `search`, so it appears and disappears with the
 * model the way the thinking controls do. `data-search` mirrors the on state.
 *
 * The search itself runs on the provider's side; the caller's job is to put the
 * answer into `forwardedProps` so the server can hand that provider its
 * built-in tool (`createChatHandler`'s function form of `tools`).
 */
export function SearchToggle({
  children,
  className,
  defaultValue,
  model,
  onValueChange,
  value,
}: SearchToggleProps): ReactElement | null {
  const [on, setOn] = useControllableState({ value, defaultValue, fallback: false })
  if (model?.search !== true) return null
  return (
    <AnimateIcon animateOnHover asChild>
      <Toggle
        data-slot="search-toggle"
        data-search={dataAttr(on)}
        pressed={on}
        size="sm"
        variant="outline"
        className={cn(`
          gap-1.5 rounded-full
          data-pressed:border-primary/40 data-pressed:bg-primary/10
          data-pressed:text-primary
          data-pressed:hover:bg-primary/15
        `, className)}
        onPressedChange={(next, details) => {
          setOn(next)
          onValueChange(next, details)
        }}
      >
        <GlobeIcon aria-hidden />
        {children}
      </Toggle>
    </AnimateIcon>
  )
}
