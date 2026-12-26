'use client'

import * as React from 'react'
import { createChartRendererAdapter } from '@tanstack/charts/adapter/renderer'
import type {
  ChartRenderer,
  ChartRendererHostOptions,
  ChartRendererRenderContext,
  ChartPoint,
  ChartTextMeasurer,
  ChartTooltipBodyTarget,
  ChartValue,
  DomChartDefinition,
} from '@tanstack/charts'

const subscribeToHydration = () => () => {}
const clientSnapshot = () => false
const serverSnapshot = () => true
const useIsomorphicLayoutEffect =
  typeof document === 'undefined' ? React.useEffect : React.useLayoutEffect

interface ChartSurfaceProps {
  markup: string
}

const ChartSurface = React.memo(
  React.forwardRef<HTMLDivElement, ChartSurfaceProps>(function ChartSurface(
    { markup },
    ref,
  ) {
    return (
      <div
        ref={ref}
        className="ts-chart-surface"
        style={{ width: '100%', height: '100%' }}
        dangerouslySetInnerHTML={{ __html: markup }}
      />
    )
  }),
  () => true,
)

export interface RendererChartCommonProps<
  TDatum = unknown,
  TXValue extends ChartValue = ChartValue,
  TYValue extends ChartValue = ChartValue,
> {
  renderer: ChartRenderer<NoInfer<TDatum>, NoInfer<TXValue>, NoInfer<TYValue>>
  ariaLabel: string
  ariaDescription?: string
  height?: number
  aspectRatio?: number
  width?: number
  initialWidth?: number
  className?: string
  style?: React.CSSProperties
  tabIndex?: number
  idPrefix?: string
  measureText?: ChartTextMeasurer
  onFocusChange?: (point: ChartPoint<TDatum, TXValue, TYValue> | null) => void
  onFocusGroupChange?: (
    points: readonly ChartPoint<TDatum, TXValue, TYValue>[],
  ) => void
  onSelect?: (point: ChartPoint<TDatum, TXValue, TYValue> | null) => void
  onRender?: (
    context: ChartRendererRenderContext<TDatum, TXValue, TYValue>,
  ) => void
}

export type RendererChartProps<
  TDatum = unknown,
  TXValue extends ChartValue = ChartValue,
  TYValue extends ChartValue = ChartValue,
> = RendererChartCommonProps<TDatum, TXValue, TYValue> & {
  definition: DomChartDefinition<TDatum, TXValue, TYValue>
}

export type RendererChartImplementationProps<
  TDatum = unknown,
  TXValue extends ChartValue = ChartValue,
  TYValue extends ChartValue = ChartValue,
> = RendererChartProps<TDatum, TXValue, TYValue> & {
  onTooltipBodyChange?: (
    target: ChartTooltipBodyTarget<TDatum, TXValue, TYValue> | null,
  ) => void
}

export function RendererChart<
  TDatum,
  TXValue extends ChartValue = ChartValue,
  TYValue extends ChartValue = ChartValue,
>(props: RendererChartProps<TDatum, TXValue, TYValue>) {
  return <RendererChartImplementation {...props} />
}

export function RendererChartImplementation<
  TDatum,
  TXValue extends ChartValue = ChartValue,
  TYValue extends ChartValue = ChartValue,
>(props: RendererChartImplementationProps<TDatum, TXValue, TYValue>) {
  const { className, style, initialWidth = 640, ...options } = props
  const { height, width, aspectRatio, renderer } = options
  const generatedId = React.useId()
  const idPrefix =
    options.idPrefix ??
    `ts-chart-${generatedId.replaceAll(/[^a-zA-Z0-9_-]/g, '')}`
  const resolvedAspectRatio =
    typeof aspectRatio === 'number' &&
    Number.isFinite(aspectRatio) &&
    aspectRatio > 0
      ? aspectRatio
      : undefined
  const cssAspectRatio =
    resolvedAspectRatio === undefined ? undefined : String(resolvedAspectRatio)
  const containerRef = React.useRef<HTMLDivElement>(null)
  const hostOptions: ChartRendererHostOptions<TDatum, TXValue, TYValue> = {
    initialWidth,
    ...options,
    idPrefix,
    aspectRatio: resolvedAspectRatio,
  }
  // Server rendering and hydration need matching initial markup. A client-only
  // mount can render once in the layout effect, with the real DOM text metrics.
  const needsInitialMarkup = React.useSyncExternalStore(
    subscribeToHydration,
    clientSnapshot,
    serverSnapshot,
  )
  const [[adapter, markup]] = React.useState(() => {
    const adapter = createChartRendererAdapter(hostOptions)
    return [adapter, needsInitialMarkup ? adapter.prerender() : ''] as const
  })

  const hydratedSvg = React.useRef<Element | null>(null)
  const previousRenderer = React.useRef(renderer)
  useIsomorphicLayoutEffect(() => {
    if (renderer !== previousRenderer.current) hydratedSvg.current = null
    previousRenderer.current = renderer
    adapter.update(hostOptions)
  })
  useIsomorphicLayoutEffect(() => {
    const container = containerRef.current
    if (!container) return
    // Reuse only the SVG present before the first mount. Activity can replay
    // layout effects on this surface after the host has cleared its children.
    if (hydratedSvg.current) container.append(hydratedSvg.current)
    else hydratedSvg.current = container.querySelector(':scope > svg.ts-chart')
    adapter.mount(container)
    return () => {
      if (hydratedSvg.current?.parentNode !== container)
        hydratedSvg.current = null
      adapter.destroy()
    }
  }, [adapter])

  return (
    <div
      className={className ? `ts-chart-host ${className}` : 'ts-chart-host'}
      style={{
        position: 'relative',
        width: width === undefined ? '100%' : width,
        height: height ?? (resolvedAspectRatio ? undefined : 320),
        aspectRatio: height === undefined ? cssAspectRatio : undefined,
        ...style,
      }}
    >
      <ChartSurface ref={containerRef} markup={markup} />
    </div>
  )
}
