import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(await readFile(join(directory, '.churchtools-session.json'), 'utf8'));
const baseUrl = config.baseUrl.replace(/\/$/, '');
const headers = { Authorization: `Login ${config.token}`, 'Content-Type': 'application/json' };
const report = { checks: {}, writeCheck: 'skipped' };

async function request(method, path, body) {
  const response = await fetch(`${baseUrl}/api/${path}`, {
    method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  const text = await response.text();
  let payload;
  try { payload = text ? JSON.parse(text) : null; } catch { payload = null; }
  return { status: response.status, ok: response.ok, payload };
}

function rows(payload) {
  const data = payload?.data ?? payload;
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object') return Object.values(data);
  return [];
}

function dataObject(payload) {
  const data = payload?.data ?? payload;
  return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
}

function status(result, count) {
  return { status: result.status, ok: result.ok, ...(count === undefined ? {} : { count }) };
}

try {
  const [calendarResult, tagResult, addressResult] = await Promise.all([
    request('GET', 'calendars'),
    request('GET', 'tags/appointment'),
    request('GET', 'addresses/search?query=Berlin')
  ]);
  const calendars = rows(calendarResult.payload);
  const tags = rows(tagResult.payload);
  const addresses = rows(addressResult.payload);
  report.checks.calendars = status(calendarResult, calendars.length);
  report.checks.appointmentTags = status(tagResult, tags.length);
  report.checks.appointmentTagFields = tags[0] ? Object.keys(tags[0]).sort() : [];
  report.checks.addressSearch = status(addressResult, addresses.length);
  report.checks.addressFields = addresses[0] ? Object.keys(addresses[0]).sort() : [];
  report.checks.addressValueType = addresses[0] ? typeof addresses[0].address : 'none';
  report.checks.addressObjectFields = addresses[0]?.address && typeof addresses[0].address === 'object'
    ? Object.keys(addresses[0].address).sort()
    : [];
  report.checks.addressDomainObjectFields = addresses[0]?.domainObject && typeof addresses[0].domainObject === 'object'
    ? Object.keys(addresses[0].domainObject).sort()
    : [];

  const from = new Date().toISOString().slice(0, 10);
  const untilDate = new Date();
  untilDate.setDate(untilDate.getDate() + 180);
  const to = untilDate.toISOString().slice(0, 10);
  const query = new URLSearchParams({ from, to });
  calendars.forEach(calendar => query.append('calendar_ids[]', String(calendar.id ?? calendar.calendarId)));
  query.append('include[]', 'titleSuffix');
  const appointmentResult = await request('GET', `calendars/appointments?${query}`);
  const appointments = rows(appointmentResult.payload);
  report.checks.appointments = status(appointmentResult, appointments.length);
  report.checks.appointmentFields = appointments[0]
    ? Object.keys(appointments[0].base ?? appointments[0]).sort()
    : [];
  report.checks.appointmentOccurrenceFields = appointments[0] ? Object.keys(appointments[0]).sort() : [];
  const firstCalendar = appointments[0]?.base?.calendar ?? appointments[0]?.calendar;
  report.checks.appointmentCalendarFields = firstCalendar && typeof firstCalendar === 'object'
    ? Object.keys(firstCalendar).sort()
    : [];

  if (appointments[0]) {
    const occurrence = appointments[0];
    const base = occurrence.base ?? occurrence;
    const calendarId = base.calendarId ?? occurrence.calendarId ?? base.calendar?.id ?? occurrence.calendar?.id;
    const appointmentId = base.id ?? base.appointmentId ?? occurrence.id;
    if (calendarId !== undefined && appointmentId !== undefined) {
      const detailResult = await request('GET', `calendars/${encodeURIComponent(calendarId)}/appointments/${encodeURIComponent(appointmentId)}?include%5B%5D=titleSuffix`);
      const detail = dataObject(detailResult.payload);
      const storedRecord = detail.appointment ?? detail.base ?? detail;
      const stored = storedRecord.base ?? storedRecord;
      const currentTagsResult = await request('GET', `tags/appointment/${appointmentId}`);
      const currentTags = rows(currentTagsResult.payload).map(tag => tag.id ?? tag.tagId).filter(id => id !== undefined);
      const body = {
        title: stored.title ?? base.title ?? '',
        titleSuffix: stored.titleSuffix ?? detail.titleSuffix ?? occurrence.titleSuffix ?? base.titleSuffix ?? '',
        subtitle: stored.subtitle ?? base.subtitle ?? '',
        startDate: stored.startDate ?? base.startDate ?? occurrence.calculated?.startDate,
        endDate: stored.endDate ?? base.endDate ?? occurrence.calculated?.endDate,
        description: stored.description ?? base.description ?? '',
        address: stored.address ?? base.address ?? '',
        allDay: Boolean(stored.allDay ?? base.allDay)
      };
      for (const field of ['isInternal', 'link', 'repeatId', 'repeatFrequency', 'repeatUntil', 'repeatOption', 'exceptions', 'additions', 'additionals', 'note', 'information', 'signup', 'onBehalfOfPid']) {
        if (field in stored) body[field] = stored[field];
        else if (field in base) body[field] = base[field];
      }
      for (const field of ['caption', 'image']) {
        if (field in stored) body[field] = stored[field];
        else if (field in base) body[field] = base[field];
      }
      const writeResult = detailResult.ok
        ? await request('PUT', `calendars/${encodeURIComponent(calendarId)}/appointments/${encodeURIComponent(appointmentId)}`, body)
        : detailResult;
      const tagWriteResult = currentTagsResult.ok
        ? await request('PUT', `tags/appointment/${encodeURIComponent(appointmentId)}`, { tagIds: currentTags })
        : currentTagsResult;
      const verifyResult = writeResult.ok
        ? await request('GET', `calendars/${encodeURIComponent(calendarId)}/appointments/${encodeURIComponent(appointmentId)}?include%5B%5D=titleSuffix`)
        : writeResult;
      const verifyData = dataObject(verifyResult.payload);
      const verifyRecord = verifyData.appointment ?? verifyData.base ?? verifyData;
      const verifyBase = verifyRecord.base ?? verifyRecord;
      const actual = {
        title: verifyBase.title ?? '',
        titleSuffix: verifyData.titleSuffix ?? verifyRecord.titleSuffix ?? verifyBase.titleSuffix ?? '',
        subtitle: verifyBase.subtitle ?? '',
        startDate: verifyBase.startDate ?? '',
        endDate: verifyBase.endDate ?? '',
        description: verifyBase.description ?? '',
        address: verifyBase.address ?? '',
        allDay: Boolean(verifyBase.allDay)
      };
      const stable = value => Array.isArray(value)
        ? value.map(stable)
        : value && typeof value === 'object'
          ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]))
          : value;
      const equivalent = (field, expected, actualValue) => {
        if (field === 'startDate' || field === 'endDate') {
          const expectedTime = Date.parse(String(expected));
          const actualTime = Date.parse(String(actualValue));
          return Number.isFinite(expectedTime) && Number.isFinite(actualTime)
            ? expectedTime === actualTime
            : String(expected ?? '') === String(actualValue ?? '');
        }
        return JSON.stringify(stable(expected ?? '')) === JSON.stringify(stable(actualValue ?? ''));
      };
      const mismatchedFields = ['title', 'titleSuffix', 'subtitle', 'startDate', 'endDate', 'description', 'address', 'allDay']
        .filter(field => !equivalent(field, body[field], actual[field]));
      const fieldMatch = verifyResult.ok && mismatchedFields.length === 0;
      const tagVerifyResult = tagWriteResult.ok
        ? await request('GET', `tags/appointment/${encodeURIComponent(appointmentId)}`)
        : tagWriteResult;
      const savedTags = rows(tagVerifyResult.payload).map(tag => tag.id ?? tag.tagId).filter(id => id !== undefined).map(String).sort();
      const expectedTags = currentTags.map(String).sort();
      report.writeCheck = {
        appointmentPut: writeResult.status,
        appointmentDetailRead: detailResult.status,
        appointmentReadBack: verifyResult.status,
        appointmentFieldsMatch: fieldMatch,
        appointmentMismatchedFields: mismatchedFields,
        appointmentReadBackFields: Object.keys(verifyBase).sort(),
        tagsRead: currentTagsResult.status,
        tagsPut: tagWriteResult.status,
        tagsReadBack: tagVerifyResult.status,
        tagsMatch: JSON.stringify(savedTags) === JSON.stringify(expectedTags)
      };
    }
  }

  const output = join(directory, 'churchtools-api-smoke-report.json');
  await writeFile(output, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(`Prüfbericht: ${output}`);
  console.log(JSON.stringify(report, null, 2));
  const allReadsOk = Object.values(report.checks).filter(value => typeof value === 'object' && 'ok' in value).every(value => value.ok);
  const writesOk = report.writeCheck === 'skipped' || (
    report.writeCheck.appointmentPut >= 200 && report.writeCheck.appointmentPut < 300 &&
    report.writeCheck.appointmentReadBack >= 200 && report.writeCheck.appointmentReadBack < 300 &&
    report.writeCheck.appointmentFieldsMatch && report.writeCheck.tagsPut >= 200 &&
    report.writeCheck.tagsPut < 300 && report.writeCheck.tagsMatch
  );
  if (!allReadsOk || !writesOk) process.exitCode = 1;
} catch (error) {
  report.error = error instanceof Error ? error.message : 'Unbekannter Fehler';
  const output = join(directory, 'churchtools-api-smoke-report.json');
  await writeFile(output, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.error(JSON.stringify(report, null, 2));
  process.exitCode = 1;
}
