// Usage: node scripts/generate-obs-inventory.mjs /path/to/upstream/protocol.json
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'

const revision = '920bef75e5f280ab8072e1b410ab75e7f4fd743d'
const bytes = await readFile(process.argv[2])
if (
  createHash('sha256').update(bytes).digest('hex') !==
  'd68addc19e020f96f7cf13bec9b01ba2fc9a00bac6d6cf6eb314276d80e041fa'
) {
  throw Error('Unexpected OBS protocol snapshot. Review the policy before updating the pin.')
}
const { requests, events, enums } = JSON.parse(bytes)
const blocked = {
  GetPersistentData: 'Arbitrary third-party storage may contain credentials.',
  SetPersistentData: 'Reserved for the owning application of each slot.',
  GetProfileParameter: 'Arbitrary profile keys may contain credentials and paths.',
  SetProfileParameter: 'Arbitrary profile keys bypass settings policy.',
  GetStreamServiceSettings: 'May disclose a stream key or service credentials.',
  SetStreamServiceSettings: 'Manage service credentials in OBS.',
  GetRecordDirectory: 'Reveals an absolute host filesystem path.',
  SetRecordDirectory: 'Arbitrary host filesystem destination.',
  GetLastReplayBufferReplay: 'Reveals an absolute host filesystem path.',
  SaveSourceScreenshot:
    'Arbitrary host filesystem destination. Take an in-memory snapshot instead.',
  BroadcastCustomEvent: 'Arbitrary third-party payload.',
  CallVendorRequest: 'Vendor-specific payload has no common security schema.',
  Sleep: 'Arbitrary delay would block the shared control session.',
}
const paired = {
  read: [
    'GetVersion',
    'GetStats',
    'GetCanvasList',
    'GetSceneList',
    'GetGroupList',
    'GetCurrentProgramScene',
    'GetCurrentPreviewScene',
    'GetStudioModeEnabled',
    'GetSceneItemList',
    'GetGroupSceneItemList',
    'GetSceneItemId',
    'GetSceneItemSource',
    'GetSceneItemTransform',
    'GetSceneItemEnabled',
    'GetSceneItemLocked',
    'GetSceneItemIndex',
    'GetSceneItemBlendMode',
    'GetSceneItemBlendMethod',
    'GetSourceActive',
    'GetInputList',
    'GetInputMute',
    'GetInputVolume',
    'GetInputAudioBalance',
    'GetInputAudioSyncOffset',
    'GetInputAudioMonitorType',
    'GetInputAudioMonitorEnabled',
    'GetInputAudioTracks',
    'GetInputDeinterlaceMode',
    'GetInputDeinterlaceFieldOrder',
    'GetSceneTransitionList',
    'GetCurrentSceneTransition',
    'GetCurrentSceneTransitionCursor',
    'GetSceneSceneTransitionOverride',
    'GetRecordStatus',
    'GetStreamStatus',
    'GetReplayBufferStatus',
    'GetVirtualCamStatus',
    'GetMediaInputStatus',
  ],
  scenes: ['SetCurrentProgramScene', 'SetCurrentPreviewScene', 'SetStudioModeEnabled'],
  items: ['SetSceneItemEnabled', 'SetSceneItemLocked', 'SetSceneItemIndex'],
  audio: [
    'SetInputMute',
    'ToggleInputMute',
    'SetInputVolume',
    'SetInputAudioBalance',
    'SetInputAudioSyncOffset',
    'SetInputAudioMonitorType',
    'SetInputAudioMonitorEnabled',
    'SetInputAudioTracks',
  ],
  media: ['SetMediaInputCursor', 'OffsetMediaInputCursor', 'TriggerMediaInputAction'],
  transitions: [
    'SetCurrentSceneTransition',
    'SetCurrentSceneTransitionDuration',
    'TriggerStudioModeTransition',
    'SetTBarPosition',
  ],
  record: [
    'StartRecord',
    'StopRecord',
    'ToggleRecord',
    'PauseRecord',
    'ResumeRecord',
    'ToggleRecordPause',
    'SplitRecordFile',
    'CreateRecordChapter',
  ],
  stream: ['StartStream', 'StopStream', 'ToggleStream', 'SendStreamCaption'],
  replay: ['StartReplayBuffer', 'StopReplayBuffer', 'ToggleReplayBuffer', 'SaveReplayBuffer'],
  virtualcam: ['StartVirtualCam', 'StopVirtualCam', 'ToggleVirtualCam'],
}
const pairedEvents = {
  read: ['canvases', 'scenes', 'scene items', 'transitions', 'outputs', 'inputs', 'media inputs'],
}
const restrictedEvents = new Set(['VendorEvent', 'CustomEvent'])
const compatibility = new Set(['GetInputAudioMonitorType', 'SetInputAudioMonitorType'])
const ownerEvents = new Set([
  'InputCreated',
  'InputSettingsChanged',
  'RecordFileChanged',
  'ReplayBufferSaved',
])
const fractional = new Set(['inputVolumeMul', 'inputVolumeDb', 'inputAudioBalance', 'position'])
const scopes = new Map(
  Object.entries(paired).flatMap(([scope, names]) => names.map((name) => [name, scope])),
)
const fields = (entries) =>
  entries.map((field) => {
    const { valueName: name, valueType: type, valueOptional, valueRestrictions } = field
    const limits =
      valueRestrictions && /^(?:>= (-?[\d.]+))(?:, <= (-?[\d.]+))?$/.exec(valueRestrictions)
    if (valueRestrictions && !limits) throw Error('Unmapped upstream restriction for ' + name)
    return {
      name,
      type,
      ...(valueOptional ? { optional: true } : {}),
      ...(limits
        ? { min: Number(limits[1]), ...(limits[2] ? { max: Number(limits[2]) } : {}) }
        : {}),
    }
  })
const requestNames = new Set(requests.map((r) => r.requestType))
for (const name of [...Object.keys(blocked), ...scopes.keys()]) {
  if (!requestNames.has(name)) throw Error('Unknown policy entry: ' + name)
}
const inventory = {
  revision,
  scopes: Object.keys(paired),
  requests: requests.map((r) => {
    const name = r.requestType
    const reason =
      blocked[name] ??
      (r.deprecated && !compatibility.has(name) ? 'Deprecated in upstream RPC v5.' : undefined)
    const inputs = fields(r.requestFields).map((f) => ({
      ...f,
      ...(f.type === 'Number' && !fractional.has(f.name) ? { integer: true } : {}),
    }))
    return {
      name,
      category: r.category,
      since: r.initialVersion,
      deprecated: r.deprecated,
      scope: reason ? 'blocked' : (scopes.get(name) ?? 'owner'),
      ...(compatibility.has(name) ? { compatibility: true } : {}),
      ...(reason ? { reason } : {}),
      input: inputs,
      output: fields(r.responseFields),
    }
  }),
  events: events.map((e) => ({
    name: e.eventType,
    category: e.category,
    since: e.initialVersion,
    subscription: e.eventSubscription,
    scope: restrictedEvents.has(e.eventType)
      ? 'blocked'
      : !ownerEvents.has(e.eventType) && pairedEvents.read.includes(e.category)
        ? 'read'
        : 'owner',
    output: fields(e.dataFields),
  })),
  eventBits: Object.fromEntries(
    enums
      .find((e) => e.enumType === 'EventSubscription')
      .enumIdentifiers.flatMap((e) => {
        const bit = /^\(1 << (\d+)\)$/.exec(String(e.enumValue))
        return bit
          ? [[e.enumIdentifier, { mask: 2 ** Number(bit[1]), since: e.initialVersion }]]
          : []
      }),
  ),
}
await writeFile(
  new URL('../server/obs/inventory.json', import.meta.url),
  JSON.stringify(inventory) + '\n',
)
