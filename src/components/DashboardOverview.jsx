import { useId, useState } from 'react'
import WorkspaceId from './WorkspaceId.jsx'
import WorkspaceAnalytics from './WorkspaceAnalytics.jsx'
import { calendarDay } from './workspaceDates.js'
import styles from './DashboardOverview.module.css'

const MAX_VISIBLE_DEALS = 5

function dealValue(deal) {
  const value = Number(deal.value)
  return Number.isFinite(value) ? value : 0
}

export default function DashboardOverview({ displayName, roleLabel, photo, stages, data, analytics, sourceStatus, sourceStates, formatMoney, formatDate, onNavigate }) {
  const [selectedStage, setSelectedStage] = useState(null)
  const pipelineTitleId = useId()
  const attentionTitleId = useId()
  const dealPaneId = useId()
  const ready = sourceStatus === 'ready'

  const { clientCount, deals } = data
  const { pipeline, billing, followUps } = analytics
  const metrics = [
    { name: 'Active clients', value: clientCount, page: 'Clients & Contacts' },
    { name: 'Open deals', value: pipeline.openCount, page: 'Sales Pipeline' },
    { name: 'Open pipeline', value: formatMoney(pipeline.openValue), page: 'Sales Pipeline' },
    { name: 'Outstanding', value: formatMoney(billing.outstanding), page: 'Billing & Invoices' },
  ]

  const stageSummary = stages.map(stage => {
    const records = deals.filter(deal => deal.stage === stage)
    return { stage, records, value: records.reduce((sum, deal) => sum + dealValue(deal), 0) }
  })
  const largestStageValue = Math.max(1, ...stageSummary.map(stage => stage.value))
  const selectedDeals = selectedStage === null ? deals : stageSummary.find(stage => stage.stage === selectedStage)?.records ?? []
  const orderedDeals = selectedDeals
    .map(deal => ({ deal, day: calendarDay(deal.expected_close) }))
    .sort((a, b) => (a.day ?? Number.MAX_SAFE_INTEGER) - (b.day ?? Number.MAX_SAFE_INTEGER))
  const dealCount = selectedDeals.length

  const queue = [
    { name: 'Deals closing soon', detail: 'Expected to close in the next 7 days', count: followUps.closingSoon, page: 'Sales Pipeline' },
    { name: 'Milestones ready to invoice', detail: 'Ready for billing', count: followUps.readyMilestones, page: 'Milestones' },
    { name: 'Overdue invoices', detail: 'Unpaid and past their due date', count: billing.overdueCount, page: 'Billing & Invoices', urgent: billing.overdueCount > 0 },
  ]

  return (
    <section className={styles.overview} aria-label="Dashboard overview">
      <header className={styles.heading}>
        <div className={styles.headingLayout}>
          <div className={styles.headingCopy}>
            <h1>Welcome back, {displayName}</h1>
            <p>Review your sales pipeline and follow-ups.</p>
          </div>
          <div className={styles.badgeDock}>
            <WorkspaceId displayName={displayName} roleLabel={roleLabel} photo={photo} />
          </div>
        </div>
      </header>

      {!ready ? (
        <p className={styles.state} role="status">
          {sourceStatus === 'error' ? 'Workspace records could not be loaded.' : 'Loading workspace records…'}
        </p>
      ) : (
        <>
          <div className={styles.metrics} role="group" aria-label="Workspace totals">
            {metrics.map(metric => (
              <button key={metric.name} className={styles.metric} type="button" onClick={() => onNavigate(metric.page)}>
                <span>{metric.name}</span><strong>{metric.value}</strong>
              </button>
            ))}
          </div>

          <div className={styles.body}>
            <section className={styles.panel} aria-labelledby={pipelineTitleId}>
              <header className={styles.panelHeader}>
                <div>
                  <h2 id={pipelineTitleId}>Sales pipeline</h2>
                  <p>Deal count and value by stage</p>
                </div>
                <button className={styles.textAction} type="button" onClick={() => onNavigate('Sales Pipeline')}>Open board</button>
              </header>

              <div className={styles.pipeline}>
                <div className={styles.stageList} role="group" aria-label="Filter deals by stage">
                  <button className={styles.stageButton} type="button" aria-controls={dealPaneId} aria-pressed={selectedStage === null} onClick={() => setSelectedStage(null)}>
                    <span className={styles.stageLabel}>All stages</span>
                    <span className={styles.stageCount}>{deals.length}</span>
                  </button>
                  {stageSummary.map(({ stage, records, value }) => (
                    <button key={stage} className={styles.stageButton} type="button" aria-controls={dealPaneId} aria-pressed={selectedStage === stage} data-closed-lost={stage === 'Closed Lost' || undefined} onClick={() => setSelectedStage(stage)}>
                      <span className={styles.stageLabel}>{stage}</span>
                      <span className={styles.stageCount}>{records.length} · {formatMoney(value)}</span>
                      <span className={styles.bar} aria-hidden="true">
                        <span className={styles.barFill} style={{ width: `${100 * Math.max(0, value) / largestStageValue}%` }} />
                      </span>
                    </button>
                  ))}
                </div>

                <div className={styles.dealPane} id={dealPaneId}>
                  <div className={styles.dealPaneHeader}>
                    <h3>{selectedStage ?? 'All deals'}</h3>
                    <p role="status">{dealCount} {dealCount === 1 ? 'deal' : 'deals'}</p>
                  </div>

                  {dealCount === 0 ? (
                    <p className={styles.empty}>{selectedStage ? 'No deals in this stage.' : 'Add a deal to start your pipeline.'}</p>
                  ) : (
                    <ul className={styles.dealList}>
                      {orderedDeals.slice(0, MAX_VISIBLE_DEALS).map(({ deal, day }) => (
                        <li key={deal.id} className={styles.deal}>
                          <div>
                            <strong>{deal.title || 'Untitled deal'}</strong>
                            <small>{deal.client_name || 'No linked client'}{day !== null && ` · Close ${formatDate(deal.expected_close)}`}</small>
                          </div>
                          <span className={styles.dealValue}>{formatMoney(dealValue(deal))}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {dealCount > MAX_VISIBLE_DEALS && <p className={styles.more}>Showing {MAX_VISIBLE_DEALS} of {dealCount} deals</p>}
                </div>
              </div>
            </section>

            <section className={`${styles.panel} ${styles.attentionPanel}`} aria-labelledby={attentionTitleId}>
              <header className={styles.panelHeader}>
                <div><h2 id={attentionTitleId}>Needs attention</h2></div>
              </header>
              <div className={styles.queue}>
                {queue.map(item => (
                  <button key={item.name} className={styles.queueItem} type="button" onClick={() => onNavigate(item.page)}>
                    <span className={styles.queueCopy}><strong>{item.name}</strong><small>{item.detail}</small></span>
                    <span className={styles.queueCount} data-empty={item.count === 0 || undefined} data-urgent={item.urgent || undefined}>{item.count}</span>
                  </button>
                ))}
              </div>
            </section>
          </div>
          <WorkspaceAnalytics analytics={analytics} sourceStates={sourceStates} formatMoney={formatMoney} initialTopic="billing" wide />
        </>
      )}
    </section>
  )
}
