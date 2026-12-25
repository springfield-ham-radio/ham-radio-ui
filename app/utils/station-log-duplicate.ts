import { type StationLogQso, type StationLogQsoInput } from '~/utils/station-log-db';

const QRZ_UPLOAD_TAGS = ['QRZCOM_QSO_UPLOAD_STATUS', 'QRZCOM_QSO_UPLOAD_DATE'] as const;

/**
 * Build input for a duplicated QSO: same fields, new start time, QSL and QRZ upload cleared.
 */
export function duplicateStationLogQsoInput(qso: StationLogQso, now = Date.now()): StationLogQsoInput {
  const adifExtra = { ...(qso.adifExtra ?? {}) };

  for (const tag of QRZ_UPLOAD_TAGS) {
    delete adifExtra[tag];
  }

  return {
    startedAt: now,
    endedAt: undefined,
    theirCallsign: qso.theirCallsign,
    frequencyHz: qso.frequencyHz,
    band: qso.band,
    mode: qso.mode,
    submode: qso.submode,
    rstSent: qso.rstSent,
    rstReceived: qso.rstReceived,
    theirName: qso.theirName,
    theirQth: qso.theirQth,
    theirGridsquare: qso.theirGridsquare,
    latitude: qso.latitude,
    longitude: qso.longitude,
    txPowerWatts: qso.txPowerWatts,
    comment: qso.comment,
    operatorCallsign: qso.operatorCallsign,
    stationCallsign: qso.stationCallsign,
    myGridsquare: qso.myGridsquare,
    myLatitude: qso.myLatitude,
    myLongitude: qso.myLongitude,
    myRig: qso.myRig,
    myAntenna: qso.myAntenna,
    qslSent: false,
    qslReceived: false,
    adifExtra: Object.keys(adifExtra).length > 0 ? adifExtra : undefined,
  };
}
