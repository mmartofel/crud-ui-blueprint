import { expect, test, type Page } from '@playwright/test'
import { expectAccessible } from './support/a11y.ts'
import { appOrigin, authFile, openAs } from './support/auth.ts'
import { callApi, deleteViaApi, expectListParams, unique } from './support/data.ts'
import { switchLanguage } from './support/shell.ts'

// Detail URLs of records created by the current test; afterEach deletes them (newest first, so tasks go before the
// persons they reference) even when the test fails.
let created: string[] = []

/** Creates a person through the UI and returns its detail URL. */
async function createPerson(page: Page, firstName: string, lastName: string, email: string) {
  await page.goto('/persons/new')
  await page.getByLabel('First name').fill(firstName)
  await page.getByLabel('Last name').fill(lastName)
  await page.getByLabel('Email').fill(email)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('heading', { level: 1, name: `${firstName} ${lastName}` })).toBeVisible()
  const url = new URL(page.url()).pathname
  created.push(url)
  return url
}

/** Creates a person through the API (fast test data) and returns its detail URL. */
async function createViaApi(page: Page, firstName: string, lastName: string, extra: object = {}) {
  const email = `${firstName}.${lastName}@example.com`.toLowerCase()
  const person = await callApi(page, 'POST', '/persons', { firstName, lastName, email, ...extra })
  const url = `/persons/${person!.id}`
  created.push(url)
  return url
}

test.beforeEach(() => {
  created = []
})

test.afterEach(async ({ page }) => {
  if (created.length && !page.url().startsWith(appOrigin)) await openAs(page)
  for (const url of created.toReversed()) await deleteViaApi(page, url)
})

test.describe('persons as writer', () => {
  test.use({ storageState: authFile('writer') })

  test('editor creates, edits and deletes a person', async ({ page }) => {
    const id = unique()
    const lastName = `E2e${id}`
    await openAs(page, '/persons')

    await page.getByRole('link', { name: 'New', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'New person' })).toBeVisible()
    await expectAccessible(page)
    await page.getByLabel('First name').fill('Anna')
    await page.getByLabel('Last name').fill(lastName)
    await page.getByLabel('Email').fill(`anna.${id}@example.com`)
    await page.getByLabel('Date of birth').fill('1990-01-15')
    await page.getByRole('combobox', { name: 'Gender' }).click()
    await page.getByRole('option', { name: 'Female' }).click()
    await page.getByRole('button', { name: 'Save' }).click()

    // Detail page of the new record.
    await expect(page.getByRole('heading', { level: 1, name: `Anna ${lastName}` })).toBeVisible()
    created.push(new URL(page.url()).pathname)
    await expect(page.getByText(`Anna ${lastName} was created.`)).toBeVisible()
    await expect(page.getByText('Jan 15, 1990')).toBeVisible()
    await expect(page.getByText('Female')).toBeVisible()
    await expectAccessible(page)

    // Edit: rename and clear the optional date (PUT replaces the record).
    await page.getByRole('link', { name: 'Edit' }).click()
    await page.getByLabel('First name').fill('Anne')
    await page.getByLabel('Date of birth').fill('')
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByRole('heading', { level: 1, name: `Anne ${lastName}` })).toBeVisible()
    await expect(page.getByText('Date of birth').locator('xpath=following-sibling::dd[1]')).toHaveText('Not provided')

    // Back through the list, so the list is cached with the person when the delete returns to it.
    await page.getByRole('link', { name: 'Back to list' }).click()
    await page.getByRole('searchbox').fill(lastName)
    await expectListParams(page, { q: lastName })
    await expect(page.getByRole('main').getByRole('link', { name: new RegExp(lastName) })).not.toHaveCount(0)
    await page.getByRole('main').getByRole('link', { name: new RegExp(lastName) }).first().click()
    await expect(page.getByRole('heading', { level: 1, name: `Anne ${lastName}` })).toBeVisible()

    // Delete with a confirmation that names the person; cancelling returns focus to the Delete button.
    await page.getByRole('button', { name: 'Delete' }).click()
    const dialog = page.getByRole('alertdialog', { name: `Delete Anne ${lastName}?` })
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    // While it fades out, the dialog's own Delete button matches too.
    await expect(dialog).toBeHidden()
    await expect(page.getByRole('button', { name: 'Delete' })).toBeFocused()
    await page.getByRole('button', { name: 'Delete' }).click()
    await expectAccessible(page, '[role=alertdialog]')
    // The list must never draw the deleted person, not even on its first render from the cache.
    await page.evaluate((name) => {
      const seen = window as unknown as { deletedShown?: boolean }
      seen.deletedShown = false
      new MutationObserver(() => {
        const links = document.querySelectorAll('main a')
        if (location.pathname === '/persons' && [...links].some((a) => a.textContent?.includes(name))) seen.deletedShown = true
      }).observe(document.body, { childList: true, subtree: true, characterData: true })
    }, lastName)
    await dialog.getByRole('button', { name: 'Delete' }).click()
    await expect(page).toHaveURL(/\/persons(\?|$)/)
    await expect(page.getByText(`Anne ${lastName} was deleted.`)).toBeVisible()
    // The Delete button is gone with the page: focus is in the list's search box.
    await expect(page.getByRole('searchbox')).toBeFocused()
    // The toast comes before the list renders: check once the list shows its (empty) result.
    await expect(page.getByRole('main').getByText('No results', { exact: true })).toBeVisible()
    expect(await page.evaluate(() => (window as unknown as { deletedShown?: boolean }).deletedShown)).toBe(false)

    await page.getByRole('searchbox').fill(lastName)
    await expect(page.getByText(`Nothing matches “${lastName}”.`, { exact: false })).toBeVisible()
    await expectAccessible(page)
  })

  // Needs the tasks resource (a task keeps its assignee in use): add this test when tasks is built.
  test('the row menu deletes a person after confirmation, and a person still in use is kept', async ({ page }) => {
    const tag = `Row${unique()}`
    await openAs(page, '/persons')
    await createViaApi(page, 'Ida', tag)
    const owner = await createViaApi(page, 'Ole', tag)
    await callApi(page, 'POST', '/tasks', { title: `Task ${tag}`, priority: 'LOW', assigneeId: Number(owner.split('/').at(-1)) })
      .then((task) => created.push(`/tasks/${task!.id}`))
    await page.goto(`/persons?q=${tag}`)
    // The menu is in the table's last column from md and beside each card below it.
    await expect(page.getByRole('button', { name: /^Actions for / })).toHaveCount(2)

    await page.getByRole('button', { name: `Actions for Ida ${tag}` }).click()
    await page.getByRole('menuitem', { name: 'Delete' }).click()
    await page.getByRole('alertdialog', { name: `Delete Ida ${tag}?` }).getByRole('button', { name: 'Delete' }).click()
    await expect(page.getByText(`Ida ${tag} was deleted.`)).toBeVisible()
    await expect(page.getByRole('button', { name: /^Actions for / })).toHaveCount(1)

    // Referenced by a task: 409 in-use, the row stays.
    await page.getByRole('button', { name: `Actions for Ole ${tag}` }).click()
    await page.getByRole('menuitem', { name: 'Delete' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click()
    await expect(page.getByText(`Ole ${tag} is still used by other records and was not deleted.`)).toBeVisible()
    await expect(page.getByRole('button', { name: `Actions for Ole ${tag}` })).toBeVisible()
  })

  test('create shows translated validation errors and saves nothing', async ({ page }) => {
    await openAs(page, '/persons/new')

    await page.getByLabel('Email').fill('not-an-email')
    await page.getByRole('button', { name: 'Save' }).click()

    await expect(page.getByLabel('First name')).toHaveAttribute('aria-invalid', 'true')
    await expect(page.getByText('This field is required.')).toHaveCount(2)
    await expect(page.getByText('Enter a valid email address.')).toBeVisible()
    await expect(page).toHaveURL('/persons/new')
  })

  test('leaving a form with unsaved changes asks first', async ({ page, isMobile }) => {
    test.skip(isMobile, 'uses the sidebar link')
    await openAs(page, '/persons/new')

    await page.getByLabel('First name').fill('Draft')
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Persons' }).click()

    const dialog = page.getByRole('alertdialog', { name: 'Leave without saving?' })
    await dialog.getByRole('button', { name: 'Stay' }).click()
    await expect(page).toHaveURL('/persons/new')
    await expect(page.getByLabel('First name')).toHaveValue('Draft')

    await page.getByRole('link', { name: 'Cancel' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Leave' }).click()
    await expect(page).toHaveURL('/persons')
  })

  test('a duplicate email is shown on the email field, in the current language', async ({ page }) => {
    const id = unique()
    const email = `dup.${id}@example.com`
    await openAs(page)
    const url = await createPerson(page, 'First', `Dup${id}`, email)

    await page.goto('/persons/new')
    await page.getByLabel('First name').fill('Second')
    await page.getByLabel('Last name').fill(`Dup${id}`)
    await page.getByLabel('Email').fill(email)
    await page.getByRole('button', { name: 'Save' }).click()

    await expect(page.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true')
    await expect(page.getByLabel('Email')).toBeFocused()
    await expect(page.getByText('This value is already in use.')).toBeVisible()
    await expect(page).toHaveURL('/persons/new')

    // The server error is translated from its code, so it follows a language switch.
    await switchLanguage(page, 'Polski')
    await expect(page.getByText('Ta wartość jest już zajęta.')).toBeVisible()

    expect(created).toEqual([url])
  })

  test('a birth date in the future is rejected by the API with a translated message', async ({ page }) => {
    await openAs(page, '/persons/new')
    const nextYear = new Date().getFullYear() + 1

    await page.getByLabel('First name').fill('Future')
    await page.getByLabel('Last name').fill(`Born${unique()}`)
    await page.getByLabel('Email').fill(`future.${unique()}@example.com`)
    await page.getByLabel('Date of birth').fill(`${nextYear}-01-01`)
    await page.getByRole('button', { name: 'Save' }).click()

    await expect(page.getByLabel('Date of birth')).toHaveAttribute('aria-invalid', 'true')
    await expect(page.getByText('Enter a date in the past.')).toBeVisible()
    await expect(page).toHaveURL('/persons/new')
  })

  test('saving over a newer version offers to reload the record', async ({ page, browser }) => {
    const id = unique()
    await openAs(page)
    const url = await createPerson(page, 'Stale', `Ver${id}`, `stale.${id}@example.com`)
    await page.goto(`${url}/edit`)

    // Someone else saves the same record in another session.
    const otherContext = await browser.newContext({ storageState: authFile('writer') })
    const other = await otherContext.newPage()
    await openAs(other, `${url}/edit`)
    await other.getByLabel('First name').fill('Newer')
    await other.getByRole('button', { name: 'Save' }).click()
    await expect(other.getByRole('heading', { level: 1, name: `Newer Ver${id}` })).toBeVisible()
    await otherContext.close()

    // Returning to the tab refetches the record in the background; the form must keep the version it started from.
    const refetch = page.waitForResponse((r) => r.url().endsWith(url.replace('/persons', '/api/persons')) && r.ok())
    await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')))
    await refetch

    await page.getByLabel('First name').fill('Older')
    await page.getByRole('button', { name: 'Save' }).click()
    const dialog = page.getByRole('alertdialog', { name: 'This record was changed' })
    await dialog.getByRole('button', { name: 'Reload' }).click()
    await expect(page.getByLabel('First name')).toHaveValue('Newer')
  })

  test('search, page size, sorting and paging are kept in the URL', async ({ page, isMobile }) => {
    test.skip(isMobile, 'sorts with the table headers, shown from md')
    const tag = `Pag${unique()}`
    await openAs(page, '/persons')
    // One more than a non-default page size, so a second page exists (the default size is left out of the URL).
    for (let i = 0; i <= 20; i++) await createViaApi(page, `P${String(i).padStart(2, '0')}`, tag)
    const firstRow = page.getByRole('table').getByRole('row').nth(1)

    await page.getByRole('searchbox').fill(tag)
    await expectListParams(page, { q: tag })
    await page.getByLabel('Rows per page').click()
    await page.getByRole('option', { name: '20', exact: true }).click()
    await expectListParams(page, { q: tag, size: '20' })
    await expect(page.getByText('1–20 of 21')).toBeVisible()

    await page.getByRole('button', { name: 'First name' }).click()
    // The second click toggles the rendered sort: wait for the first one to render.
    await expect(page.getByRole('columnheader', { name: /First name/ })).toHaveAttribute('aria-sort', 'ascending')
    await page.getByRole('button', { name: 'First name' }).click()
    await expectListParams(page, { q: tag, size: '20', sort: 'firstName,desc' })
    await expect(firstRow).toContainText('P20')

    await page.getByRole('button', { name: 'Next page' }).click()
    await expectListParams(page, { q: tag, size: '20', sort: 'firstName,desc', page: '1' })
    await expect(firstRow).toContainText('P00')

    // The state survives a reload and Back returns to the previous page.
    await page.reload()
    await expect(firstRow).toContainText('P00')
    await page.goBack()
    await expectListParams(page, { q: tag, size: '20', sort: 'firstName,desc' })
    await expect(firstRow).toContainText('P20')

    // A page past the end (an old link) moves to the last page.
    await page.goto(`/persons?q=${tag}&size=20&page=99`)
    await expectListParams(page, { q: tag, size: '20', page: '1' })
    await expect(page.getByText('21–21 of 21')).toBeVisible()
  })

  test('status, availability and address are saved and shown as a badge and an address block', async ({ page }) => {
    const id = unique()
    const lastName = `Addr${id}`
    await openAs(page, '/persons/new')

    // A new record starts with the contract default status.
    await expect(page.getByRole('combobox', { name: 'Status' })).toHaveText('Available')
    await page.getByLabel('First name').fill('Ola')
    await page.getByLabel('Last name').fill(lastName)
    await page.getByLabel('Email').fill(`ola.${id}@example.com`)
    await page.getByRole('combobox', { name: 'Status' }).click()
    await page.getByRole('option', { name: 'Unavailable' }).click()
    await page.getByLabel('Available from').fill('2026-03-01')
    await page.getByLabel('Available to').fill('2026-03-31')
    const address = page.getByRole('group', { name: 'Address' })
    await address.getByLabel('Street').fill('Floriańska 1')
    await address.getByLabel('Postal code').fill('31-019')
    await address.getByLabel('City').fill('Kraków')
    await address.getByRole('combobox', { name: 'Country' }).click()
    await page.getByPlaceholder('Search countries…').fill('pola')
    await page.getByRole('option', { name: 'Poland' }).click()
    await expect(address.getByRole('combobox', { name: 'Country' })).toHaveText('Poland')
    await page.getByRole('button', { name: 'Save' }).click()

    await expect(page.getByRole('heading', { level: 1, name: `Ola ${lastName}` })).toBeVisible()
    created.push(new URL(page.url()).pathname)
    await expect(page.getByText('Unavailable')).toBeVisible()
    await expect(page.getByText('Mar 31, 2026')).toBeVisible()
    await expect(page.getByText('Address', { exact: true })).toBeVisible()
    await expect(page.getByText('Kraków')).toBeVisible()
    await expect(page.getByText('Poland')).toBeVisible()

    // Country names follow the UI language (Intl.DisplayNames), the stored code stays the same.
    await switchLanguage(page, 'Polski')
    await expect(page.getByText('Polska')).toBeVisible()
    await expect(page.getByText('Niedostępna')).toBeVisible()

    // Emptying every address part removes the address.
    await page.getByRole('link', { name: 'Edytuj' }).click()
    const adres = page.getByRole('group', { name: 'Adres' })
    for (const label of ['Ulica', 'Kod pocztowy', 'Miasto']) await adres.getByLabel(label).fill('')
    await adres.getByRole('combobox', { name: 'Kraj' }).click()
    await page.getByRole('option', { name: '— brak —' }).click()
    await page.getByRole('button', { name: 'Zapisz' }).click()
    await expect(page.getByText('Kraków')).toHaveCount(0)
    await expect(page.getByText('Polska')).toHaveCount(0)
  })

  test('an availability end before its start is rejected on the field and nothing is saved', async ({ page }) => {
    await openAs(page, '/persons/new')
    await page.getByLabel('First name').fill('Range')
    await page.getByLabel('Last name').fill(`Range${unique()}`)
    await page.getByLabel('Email').fill(`range.${unique()}@example.com`)
    await page.getByLabel('Available from').fill('2026-05-10')
    await page.getByLabel('Available to').fill('2026-05-01')
    await page.getByRole('button', { name: 'Save' }).click()

    await expect(page.getByLabel('Available to')).toHaveAttribute('aria-invalid', 'true')
    await expect(page.getByText('The end date cannot be earlier than the start date.')).toBeVisible()
    await expect(page).toHaveURL('/persons/new')

    // Fixing the start date clears the error on the end date.
    await page.getByLabel('Available from').fill('2026-04-01')
    await expect(page.getByText('The end date cannot be earlier than the start date.')).toHaveCount(0)
  })

  test('list filters are kept in the URL, combine with search and can be cleared', async ({ page, isMobile }) => {
    test.skip(isMobile, 'filters are a row from md; the sheet is tested on mobile')
    const tag = `Flt${unique()}`
    await openAs(page, '/persons')
    await createViaApi(page, 'Pia', tag, { status: 'AVAILABLE', address: { city: 'Gdańsk', countryCode: 'PL' } })
    await createViaApi(page, 'Dirk', tag, {
      status: 'AVAILABLE',
      availableFrom: '2026-07-01',
      address: { city: 'Berlin', countryCode: 'DE' },
    })
    await createViaApi(page, 'Una', tag, { status: 'UNAVAILABLE', address: { countryCode: 'PL' } })
    await page.goto(`/persons?q=${tag}`)
    const table = page.getByRole('table')
    await expect(table.getByRole('row')).toHaveCount(4)
    await expect(table.getByRole('columnheader', { name: 'City' })).toBeVisible()
    await expect(table.getByText('Berlin')).toBeVisible()

    const filters = page.getByRole('group', { name: 'Filters' })
    await filters.getByRole('combobox', { name: 'Country' }).click()
    await page.getByPlaceholder('Search countries…').fill('Poland')
    await page.getByRole('option', { name: 'Poland' }).click()
    await expectListParams(page, { q: tag, countryCode: 'PL' })
    await expect(table.getByRole('row')).toHaveCount(3)

    await filters.getByRole('combobox', { name: 'Status' }).click()
    await page.getByRole('option', { name: 'Unavailable' }).click()
    await expectListParams(page, { q: tag, countryCode: 'PL', status: 'UNAVAILABLE' })
    await expect(table.getByRole('row')).toHaveCount(2)
    await expect(table).toContainText('Una')
    await expect(page.getByRole('button', { name: 'Remove filter Status: Unavailable' })).toBeVisible()

    // The filters survive a reload.
    await page.reload()
    await expect(table.getByRole('row')).toHaveCount(2)
    await expect(filters.getByRole('combobox', { name: 'Status' })).toHaveText('Unavailable')

    await filters.getByRole('button', { name: 'Clear filters' }).click()
    await expectListParams(page, { q: tag })
    await expect(filters.getByRole('combobox', { name: 'Status' })).toBeFocused()
    await expect(filters.getByRole('combobox', { name: 'Country' })).toHaveText('Any')
    await expect(table.getByRole('row')).toHaveCount(4)

    // availableOn: AVAILABLE persons whose window contains the date (Dirk only from July).
    await filters.getByLabel('Available on').fill('2026-06-15')
    await expectListParams(page, { q: tag, availableOn: '2026-06-15' })
    await expect(table.getByRole('row')).toHaveCount(2)
    await expect(table).toContainText('Pia')

    // A chip removes its filter.
    await page.getByRole('button', { name: 'Remove filter Available on: Jun 15, 2026' }).click()
    await expectListParams(page, { q: tag })
    // The URL changes before the input re-renders: filling the same date into the stale input would be ignored.
    await expect(filters.getByLabel('Available on')).toHaveValue('')

    // No match: the empty state says so and clears the filters.
    await filters.getByLabel('Available on').fill('2026-06-15')
    // Wait until the page shows the date filter: a second change starts from the params of the last render,
    // and the URL changes before that render.
    await expect(page.getByRole('button', { name: 'Remove filter Available on: Jun 15, 2026' })).toBeVisible()
    await filters.getByRole('combobox', { name: 'Status' }).click()
    await page.getByRole('option', { name: 'Unavailable' }).click()
    await expect(page.getByText('No matching records')).toBeVisible()
    await page.getByRole('main').getByRole('button', { name: 'Clear filters' }).last().click()
    await expectListParams(page, { q: tag })
  })

  test('a table wider than the screen keeps Status in view and fades the edge with more columns', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the table is shown from md')
    await page.setViewportSize({ width: 768, height: 900 })
    const tag = `Wide${unique()}`
    await openAs(page, '/persons')
    await createViaApi(page, 'Maximilian', `${tag}-Schwarzenberger-Hohenlohe`, { status: 'UNAVAILABLE' })
    await page.goto(`/persons?q=${tag}`)

    const table = page.getByRole('table')
    const status = table.getByRole('columnheader', { name: 'Status' })
    await expect(status).toBeInViewport()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

    const right = page.locator('[data-slot=scroll-hint][data-side=right]')
    const left = page.locator('[data-slot=scroll-hint][data-side=left]')
    await expect(right).toHaveCSS('opacity', '1')
    await expect(left).toHaveCSS('opacity', '0')

    // Scrolled to the end: the last column is in view and the fade moves to the left edge.
    await page.locator('[data-slot=table-container]').evaluate((el) => el.scrollTo({ left: el.scrollWidth }))
    await expect(table.getByRole('columnheader', { name: 'Date of birth' })).toBeInViewport()
    await expect(right).toHaveCSS('opacity', '0')
    await expect(left).toHaveCSS('opacity', '1')

    // Wide enough for every column (this row is very long): no fade.
    await page.setViewportSize({ width: 2560, height: 900 })
    await expect(right).toHaveCSS('opacity', '0')
    await expect(left).toHaveCSS('opacity', '0')
  })

  test('a filter value the contract rejects is ignored instead of failing the list', async ({ page }) => {
    const tag = `Bad${unique()}`
    await openAs(page, '/persons')
    await createViaApi(page, 'Bea', tag)
    const listCall = page.waitForResponse((r) => r.url().includes('/api/persons?'))
    await page.goto(`/persons?q=${tag}&status=SOMETIMES&countryCode=pl`)
    const response = await listCall
    expect(response.status()).toBe(200)
    expect(new URL(response.url()).searchParams.has('status')).toBe(false)
    await expect(page.getByRole('link', { name: new RegExp(tag) }).first()).toBeVisible()
  })

  test('on a 375 px screen the filters open in a sheet', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'the sheet is shown below md')
    await page.setViewportSize({ width: 375, height: 800 })
    const tag = `Sht${unique()}`
    await openAs(page, '/persons')
    await createViaApi(page, 'Sam', tag, { status: 'UNAVAILABLE' })
    await createViaApi(page, 'Sue', tag)
    await page.goto(`/persons?q=${tag}`)
    await expect(page.getByRole('link', { name: new RegExp(tag) })).toHaveCount(2)

    await page.getByRole('button', { name: 'Filters' }).click()
    const sheet = page.getByRole('dialog', { name: 'Filters' })
    await sheet.getByRole('combobox', { name: 'Status' }).click()
    await page.getByRole('option', { name: 'Unavailable' }).click()
    await expectListParams(page, { q: tag, status: 'UNAVAILABLE' })
    await sheet.getByRole('button', { name: 'Close filters' }).click()
    await expect(sheet).toBeHidden()

    await expect(page.getByRole('link', { name: new RegExp(tag) })).toHaveCount(1)
    // The card's link holds only the title (it covers the card); the subtitle is next to it in the list item.
    await expect(page.getByRole('listitem').filter({ has: page.getByRole('link', { name: `Sam ${tag}` }) })).toContainText('Unavailable')
    await expect(page.getByRole('button', { name: /Filters.*1 active/ })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })

  test('on a 375 px screen the list shows cards titled by the display name', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'cards are shown below md')
    await page.setViewportSize({ width: 375, height: 800 })
    const tag = `Card${unique()}`
    await openAs(page, '/persons')
    const url = await createViaApi(page, 'Anna', tag)

    await page.goto(`/persons?q=${tag}`)
    const card = page.getByRole('link', { name: `Anna ${tag}` })
    // The link holds only the title (it covers the card); the subtitle is next to it in the list item.
    await expect(page.getByRole('listitem').filter({ has: card })).toContainText(`anna.${tag.toLowerCase()}@example.com`)
    await expect(page.getByRole('table')).toBeHidden()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

    await card.click()
    await expect(page).toHaveURL(url)
    await expect(page.getByRole('heading', { level: 1, name: `Anna ${tag}` })).toBeVisible()
  })
})

test.describe('persons as reader', () => {
  test.use({ storageState: authFile('reader') })

  test('viewer sees no write actions and cannot open the form', async ({ page }) => {
    await openAs(page, '/persons')

    await expect(page.getByRole('heading', { level: 1, name: 'Persons' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'New', exact: true })).toHaveCount(0)

    await page.goto('/persons/new')
    await expect(page.getByRole('heading', { level: 1, name: 'Access denied' })).toBeVisible()
    await expectAccessible(page)
  })

  test('an unknown person id shows the 404 page', async ({ page }) => {
    await openAs(page, '/persons/999999999')
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
  })
})
