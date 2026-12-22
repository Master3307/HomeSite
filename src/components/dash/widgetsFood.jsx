import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { integrationGet, integrationPost } from '../../lib/dashIntegrations.js'
import { MEALS, amount, byMeal, foodName, kcalOf, mealAt, shiftDay, timeFor } from '../../lib/food.js'
import { Bar, Facts, Icon, OpenLink, Section, Tabs } from './detailParts.jsx'
import { LoadError, Loading, useRemote } from './kit.jsx'
import { useWidgetIntegrations } from './widgetsIntegrations.jsx'
import '../../styles/food.css'

/*
 * The food diary of a connected Food Tracker: calories, macros and water of
 * the day, and logging. The details show any day and a week, and log from
 * what's eaten often, a search, set meals or plain calories. What's logged
 * here is real there; removing can be undone.
 */

const MACROS = [
  ['carbsG', 'carbs'],
  ['proteinG', 'protein'],
  ['fatG', 'fat'],
]

/* One day, and everything that changes it. */
function useDiary(item, date = null) {
  const { data, error, loading, reload } = useRemote(`food:${item.id}:${date ?? 'today'}`, (signal) => integrationGet(item.id, 'day', { date }, signal), { refresh: 300, private: true })
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(null)
  async function act(action, body) {
    setBusy(true)
    setFailed(null)
    try {
      const answer = await integrationPost(item.id, action, body)
      reload()
      return answer
    } catch (problem) {
      setFailed(problem.message)
      return null
    } finally {
      setBusy(false)
    }
  }
  return { day: data, error, loading, reload, busy, failed, act }
}

function useNumbers() {
  const { i18n } = useTranslation('dash')
  return (value, digits = 0) => (Number(value) || 0).toLocaleString(i18n.language, { maximumFractionDigits: digits })
}

function Totals({ day }) {
  const { t } = useTranslation('dash')
  const number = useNumbers()
  const { totals, goals = {} } = day
  const kcal = totals.kcal ?? 0
  const left = goals.kcal ? goals.kcal - kcal : null
  return (
    <div className="dash-food__totals">
      <p className="dash-food__kcal">
        <strong>{number(kcal)}</strong>
        <span>{goals.kcal ? t('widgets.food.ofGoal', { goal: number(goals.kcal) }) : 'kcal'}</span>
        {left !== null && <em className={left < 0 ? 'is-over' : ''}>{t(left < 0 ? 'widgets.food.over' : 'widgets.food.left', { kcal: number(Math.abs(left)) })}</em>}
      </p>
      {goals.kcal > 0 && <Bar value={(kcal / goals.kcal) * 100} />}
      <div className="dash-food__macros">
        {MACROS.map(([key, name]) => (
          <span key={key}>
            {t(`widgets.food.${name}`)}
            <strong>
              {number(totals[key])}
              {goals[key] ? ` / ${number(goals[key])}` : ''} g
            </strong>
          </span>
        ))}
      </div>
    </div>
  )
}

const LITRES = 1000
function Water({ diary, amounts, undo = false }) {
  const { t } = useTranslation('dash')
  const number = useNumbers()
  const { water } = diary.day
  if (!water) return null
  const litres = (ml) => `${number(ml / LITRES, 2)} l`
  const last = water.entries?.at(-1)
  return (
    <div className="dash-food__water">
      <span>
        <Icon name="water_drop" />
        <strong>{litres(water.totalMl)}</strong>
        {water.goalMl ? ` / ${litres(water.goalMl)}` : ''}
      </span>
      {/* water always counts for now, so only today has the buttons */}
      {amounts.map((ml) => (
        <button key={ml} type="button" className="dash-chip-button" disabled={diary.busy} onClick={() => diary.act('water', { ml })} aria-label={t('widgets.food.drink', { ml })}>
          +{ml} ml
        </button>
      ))}
      {undo && last && (
        <button type="button" className="dash-chip-button" disabled={diary.busy} onClick={() => diary.act('unwater', { id: last.id })}>
          <Icon name="undo" />
          {t('widgets.food.undoWater', { ml: last.ml })}
        </button>
      )}
    </div>
  )
}
const waterAmounts = (widget) => {
  const chosen = String(widget.options.water ?? '').split(/[,;\s]+/).map(Number).filter((ml) => Number.isInteger(ml) && ml > 0 && ml <= 5000)
  return chosen.length ? chosen.slice(0, 4) : [250, 500]
}

export function FoodView({ widget }) {
  const { picked, empty } = useWidgetIntegrations(widget, 'food')
  return empty ?? <FoodToday item={picked[0]} widget={widget} />
}

function FoodToday({ item, widget }) {
  const { t, i18n } = useTranslation('dash')
  const number = useNumbers()
  const diary = useDiary(item)
  const { day, error, reload } = diary
  if (!day) return error ? <LoadError error={error} onRetry={reload} /> : <Loading lines={4} />
  const latest = [...(day.entries ?? [])].sort((a, b) => String(b.eatenAt).localeCompare(String(a.eatenAt)))
  return (
    <div className="dash-food">
      <Totals day={day} />
      {widget.options.showWater !== false && <Water diary={diary} amounts={waterAmounts(widget)} />}
      {widget.options.entries !== false && (
        <ul className="dash-food__latest">
          {latest.map((entry) => (
            <li key={entry.id}>
              <span>{entry.food ? foodName(entry.food.names, i18n.language) : entry.quickName || t('widgets.food.quick')}</span>
              <span>{entry.kcal === null ? '?' : number(entry.kcal)}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="dash-food__foot">
        <button type="button" className="dash-button dash-button--small" onClick={() => window.dispatchEvent(new CustomEvent('dash:open-widget', { detail: widget.id }))}>
          <Icon name="add" />
          {t('widgets.food.log')}
        </button>
        {day.streak?.current > 0 && (
          <span title={t('widgets.food.streak', { count: day.streak.current })}>
            <Icon name="local_fire_department" />
            {day.streak.current}
          </span>
        )}
      </div>
      {diary.failed && <LoadError compact error={diary.failed} />}
    </div>
  )
}

/* ---------- details ---------- */

export function FoodDetail({ widget }) {
  const { picked, empty } = useWidgetIntegrations(widget, 'food')
  return empty ?? <Diary key={picked[0].id} item={picked[0]} widget={widget} />
}

function Diary({ item, widget }) {
  const { t, i18n } = useTranslation('dash')
  const [date, setDate] = useState(null) // null: today, as the Food Tracker counts it
  const [removed, setRemoved] = useState(null)
  const [meal, setMeal] = useState(() => mealAt())
  const diary = useDiary(item, date)
  const { day, error, reload } = diary
  const go = (by) => {
    const next = shiftDay(day.day, by)
    setRemoved(null)
    setDate(next >= day.today ? null : next)
  }
  if (!day) return error ? <LoadError error={error} onRetry={reload} /> : <Loading lines={8} />
  const isToday = day.day === day.today
  const label = new Date(`${day.day}T12:00:00`).toLocaleDateString(i18n.language, { weekday: 'long', day: 'numeric', month: 'long' })
  const log = (action, body) => diary.act(action, { meal, ...(isToday ? {} : { eatenAt: timeFor(day.day, meal) }), ...body })
  return (
    <div className="dash-food-detail">
      <div>
        <div className="dash-food-detail__day">
          <button type="button" className="dash-tool" onClick={() => go(-1)} aria-label={t('widgets.food.before')} title={t('widgets.food.before')}>
            <Icon name="chevron_left" />
          </button>
          <strong>{isToday ? t('widgets.food.today', { date: label }) : label}</strong>
          <button type="button" className="dash-tool" disabled={isToday} onClick={() => go(1)} aria-label={t('widgets.food.after')} title={t('widgets.food.after')}>
            <Icon name="chevron_right" />
          </button>
        </div>
        <Totals day={day} />
        <Water diary={diary} amounts={isToday ? waterAmounts(widget) : []} undo={isToday} />
        {removed && (
          <p className="dash-food__removed" role="status">
            {t('widgets.food.removed', { name: removed.name })}
            <button type="button" className="dash-link-button" onClick={async () => (await diary.act('restore', { id: removed.id })) && setRemoved(null)}>
              {t('widgets.food.undo')}
            </button>
          </p>
        )}
        {diary.failed && <LoadError compact error={diary.failed} />}
        {byMeal(day.entries).map((one) => (
          <Meal key={one.meal} {...one} busy={diary.busy} onRemove={async (entry, name) => (await diary.act('remove', { id: entry.id })) && setRemoved({ id: entry.id, name })} />
        ))}
        {!day.entries?.length && <p className="dash-muted">{t('widgets.food.nothing')}</p>}
      </div>
      <div>
        <AddFood item={item} meal={meal} setMeal={setMeal} log={log} busy={diary.busy} />
        <Week item={item} day={day} />
        <div className="dash-row">
          <OpenLink href={item.url} quiet>
            {t('detail.openService', { name: item.name })}
          </OpenLink>
        </div>
      </div>
    </div>
  )
}

function Meal({ meal, entries, busy, onRemove }) {
  const { t, i18n } = useTranslation('dash')
  const number = useNumbers()
  return (
    <Section title={t(`widgets.food.meals.${meal}`)} end={<span className="dash-muted">{number(entries.reduce((sum, entry) => sum + (entry.kcal ?? 0), 0))} kcal</span>}>
      <ul className="dash-food__entries">
        {entries.map((entry) => {
          const name = entry.food ? foodName(entry.food.names, i18n.language) : entry.quickName || t('widgets.food.quick')
          return (
            <li key={entry.id}>
              <span>
                {name}
                <small>{[entry.food?.brand, entry.grams && `${number(entry.grams, 1)} g`].filter(Boolean).join(' · ')}</small>
              </span>
              <span>{entry.kcal === null ? '?' : number(entry.kcal)}</span>
              <button type="button" className="dash-tool" disabled={busy} onClick={() => onRemove(entry, name)} aria-label={t('widgets.food.remove', { name })} title={t('widgets.food.remove', { name })}>
                <Icon name="close" />
              </button>
            </li>
          )
        })}
      </ul>
    </Section>
  )
}

function AddFood({ item, meal, setMeal, log, busy }) {
  const { t, i18n } = useTranslation('dash')
  const number = useNumbers()
  const [query, setQuery] = useState('')
  const [asked, setAsked] = useState('')
  const [list, setList] = useState('latest')
  const [food, setFood] = useState(null)
  const [done, setDone] = useState(null)
  const searching = asked.length > 1
  const { data, error, reload } = useRemote(
    list === 'quick' && !searching ? null : `food:${item.id}:${searching ? `search:${asked}` : list}`,
    (signal) => (searching ? integrationGet(item.id, 'search', { q: asked }, signal) : list === 'sets' ? integrationGet(item.id, 'setMeals', {}, signal) : integrationGet(item.id, 'foods', { list }, signal)),
    { refresh: searching ? 3600 : 120, enabled: searching || list !== 'quick', private: true },
  )
  const say = (answer, name) => {
    if (!answer) return
    setFood(null)
    setDone(t(answer.missing ? 'widgets.food.partly' : 'widgets.food.logged', { name, count: answer.missing }))
  }
  const foods = data?.foods
  // an older Food Tracker has one list of what was eaten lately
  const lists = ['latest', ...(foods && data.lists === false ? [] : ['usual', 'favourites']), 'sets', 'quick']
  return (
    <Section
      title={t('widgets.food.add')}
      end={
        <select value={meal} onChange={(event) => setMeal(event.target.value)} aria-label={t('widgets.food.meal')}>
          {MEALS.map((one) => (
            <option key={one} value={one}>
              {t(`widgets.food.meals.${one}`)}
            </option>
          ))}
        </select>
      }
    >
      <form
        className="dash-dt__filter dash-food__search"
        role="search"
        onSubmit={(event) => {
          event.preventDefault()
          setFood(null)
          setDone(null)
          setAsked(query.trim())
        }}
      >
        <Icon name="search" />
        <input
          type="search"
          value={query}
          placeholder={t('widgets.food.search')}
          aria-label={t('widgets.food.search')}
          onChange={(event) => {
            setQuery(event.target.value)
            if (!event.target.value) setAsked('')
          }}
        />
        <button type="submit" className="dash-button dash-button--quiet dash-button--small">
          {t('widgets.food.find')}
        </button>
      </form>
      {!searching && <Tabs value={list} label={t('widgets.food.add')} onChange={(next) => (setList(next), setFood(null), setDone(null))} items={lists.map((id) => [id, t(`widgets.food.lists.${id}`)])} />}
      {done && (
        <p className="dash-hint dash-ok" role="status">
          {done}
        </p>
      )}
      {list === 'quick' && !searching ? (
        <Quick busy={busy} onLog={async (body) => say(await log('quick', body), body.name || t('widgets.food.quick'))} />
      ) : !data ? (
        error ? <LoadError error={error} onRetry={reload} /> : <Loading lines={5} />
      ) : list === 'sets' && !searching ? (
        <ul className="dash-food__foods">
          {(data.setMeals ?? []).map((set) => (
            <li key={set.id}>
              <button type="button" disabled={busy} onClick={async () => say(await log('setMeal', { id: set.id }), set.name)}>
                <span>
                  {set.name}
                  <small>{set.items.map((one) => foodName(one.names, i18n.language)).join(', ')}</small>
                </span>
                <Icon name="add" />
              </button>
            </li>
          ))}
          {!data.setMeals?.length && <li className="dash-muted">{t('widgets.food.noSets')}</li>}
        </ul>
      ) : (
        <ul className="dash-food__foods">
          {(foods ?? []).map((one) => {
            const kcal = kcalOf(one, 100)
            return (
              <li key={one.id}>
                <button type="button" aria-expanded={food === one.id} onClick={() => (setFood(food === one.id ? null : one.id), setDone(null))}>
                  <span>
                    {foodName(one.names, i18n.language)}
                    {one.brand && <small>{one.brand}</small>}
                  </span>
                  <small>{kcal === null ? '' : t('widgets.food.per100', { kcal: number(kcal) })}</small>
                </button>
                {food === one.id && <Amount food={one} item={item} busy={busy} onLog={async (body) => say(await log('log', { foodId: one.id, ...body }), foodName(one.names, i18n.language))} />}
              </li>
            )
          })}
          {!foods?.length && <li className="dash-muted">{t(data.notSaved ? 'widgets.food.notSaved' : 'widgets.food.noFoods')}</li>}
        </ul>
      )}
    </Section>
  )
}

/* How much of it: grams, or its portions. */
function Amount({ food, item, busy, onLog }) {
  const { t } = useTranslation('dash')
  const number = useNumbers()
  // the lists of an older Food Tracker come without portions
  const { data: whole } = useRemote(`food:${item.id}:one:${food.id}`, (signal) => integrationGet(item.id, 'food', { id: food.id }, signal), { refresh: 3600, enabled: !food.portions?.length, private: true })
  const portions = (food.portions?.length ? food : whole)?.portions ?? []
  const [portion, setPortion] = useState(null)
  const [text, setText] = useState(food.lastGrams ? String(food.lastGrams) : '100')
  const value = amount(text)
  const chosen = portions.find((one) => one.id === portion)
  const kcal = kcalOf(food, chosen ? chosen.grams * (value ?? 0) : value)
  return (
    <form
      className="dash-food__amount"
      onSubmit={(event) => {
        event.preventDefault()
        if (value) onLog(chosen ? { portionId: chosen.id, count: value } : { grams: value })
      }}
    >
      {portions.length > 0 && (
        <div className="dash-food__portions">
          {[{ id: null, label: t('widgets.food.grams') }, ...portions].map((one) => (
            <button
              key={one.id ?? 'grams'}
              type="button"
              className={`dash-chip-button${portion === one.id ? ' is-active' : ''}`}
              aria-pressed={portion === one.id}
              onClick={() => {
                setPortion(one.id)
                setText(one.id === null ? String(food.lastGrams ?? 100) : '1')
              }}
            >
              {one.label}
              {one.grams ? ` (${number(one.grams, 1)} g)` : ''}
            </button>
          ))}
        </div>
      )}
      <label>
        <input autoFocus type="text" inputMode="decimal" value={text} onFocus={(event) => event.target.select()} onChange={(event) => setText(event.target.value)} aria-label={t('widgets.food.amount')} />
        <span>{chosen ? '×' : 'g'}</span>
      </label>
      <span className="dash-muted">{kcal === null ? '' : `${number(kcal)} kcal`}</span>
      <button type="submit" className="dash-button dash-button--small" disabled={!value || busy}>
        {t('widgets.food.log')}
      </button>
    </form>
  )
}

function Quick({ busy, onLog }) {
  const { t } = useTranslation('dash')
  const [kcal, setKcal] = useState('')
  const [name, setName] = useState('')
  const value = amount(kcal)
  return (
    <form
      className="dash-food__quick"
      onSubmit={(event) => {
        event.preventDefault()
        if (value) onLog({ kcal: value, name: name.trim() }).then(() => (setKcal(''), setName('')))
      }}
    >
      <label>
        <span>kcal</span>
        <input type="text" inputMode="numeric" value={kcal} onChange={(event) => setKcal(event.target.value)} />
      </label>
      <label>
        <span>{t('widgets.food.quickName')}</span>
        <input type="text" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <button type="submit" className="dash-button dash-button--small" disabled={!value || busy}>
        {t('widgets.food.log')}
      </button>
    </form>
  )
}

function Week({ item, day }) {
  const { t, i18n } = useTranslation('dash')
  const number = useNumbers()
  const { data } = useRemote(`food:${item.id}:week:${day.day}`, (signal) => integrationGet(item.id, 'stats', { to: day.day, days: 7 }, signal), { refresh: 900, private: true })
  const known = (data?.days ?? []).filter((one) => one.kcal !== null)
  if (!known.length) return null
  const most = Math.max(day.goals?.kcal ?? 0, ...known.map((one) => one.kcal))
  return (
    <Section title={t('widgets.food.week')}>
      <div className="dash-food__week">
        {data.days.map((one) => (
          <Bar key={one.day} label={new Date(`${one.day}T12:00:00`).toLocaleDateString(i18n.language, { weekday: 'short' })} value={((one.kcal ?? 0) / most) * 100} end={one.kcal === null ? '–' : `${number(one.kcal)} kcal`} />
        ))}
      </div>
      <Facts
        items={[
          ['query_stats', t('widgets.food.average'), `${number(known.reduce((sum, one) => sum + one.kcal, 0) / known.length)} kcal`],
          data.top?.[0] && ['star', t('widgets.food.top'), foodName(data.top[0].names, i18n.language)],
        ]}
      />
    </Section>
  )
}
