import Highcharts, { type Options } from 'highcharts'
import 'highcharts/modules/accessibility'
import { useEffect, useRef } from 'react'

const chartDefaults: Options = {
  chart: {
    animation: false,
    backgroundColor: 'transparent',
    style: { fontFamily: 'var(--font-family-sans)' },
  },
  title: { text: '' },
  legend: { enabled: false },
  plotOptions: { series: { animation: false } },
  tooltip: {
    backgroundColor: 'var(--summary-panel)',
    borderColor: 'var(--summary-border)',
    style: { color: 'var(--summary-text)', fontSize: '12px' },
    valueDecimals: 0,
  },
}

export default function ProjectSummaryChart({ options }: { options: Options }) {
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!container.current) return
    const chart = Highcharts.chart(
      container.current,
      Highcharts.merge(chartDefaults, options),
    )
    return () => chart.destroy()
  }, [options])

  return <div className="td-project-summary__chart" ref={container} />
}
