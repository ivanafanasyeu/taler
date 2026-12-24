import {
  errorSchema,
  routes,
  type ApiError,
  type ErrorCode,
  type RouteBody,
  type RouteName,
  type RouteResponse,
} from '../../shared/api.ts'

export class ApiFailure extends Error {
  readonly code: ErrorCode | 'offline'
  readonly fields: ApiError['fields']

  constructor(code: ErrorCode | 'offline', fields?: ApiError['fields']) {
    super(code)
    this.name = 'ApiFailure'
    this.code = code
    this.fields = fields
  }
}

type ParamNames<Path extends string> = Path extends `${string}:${infer Name}/${infer Rest}`
  ? Name | ParamNames<Rest>
  : Path extends `${string}:${infer Name}`
    ? Name
    : never

type Options<Name extends RouteName> = (RouteBody<Name> extends undefined
  ? { body?: undefined }
  : { body: RouteBody<Name> }) &
  ([ParamNames<(typeof routes)[Name]['path']>] extends [never]
    ? { params?: undefined }
    : { params: Record<ParamNames<(typeof routes)[Name]['path']>, string> })

type Arguments<Name extends RouteName> =
  Record<string, never> extends Options<Name> ? [] : [Options<Name>]

let sessionEnded = () => {}
export const onSessionEnded = (listener: () => void) => {
  sessionEnded = listener
}

export async function call<Name extends RouteName>(
  name: Name,
  ...[options]: Arguments<Name>
): Promise<RouteResponse<Name>> {
  const route = routes[name]
  const { body, params }: { body?: unknown; params?: Record<string, string> } = options ?? {}
  const path = route.path.replace(/:(\w+)/g, (_, key: string) =>
    encodeURIComponent(params?.[key] ?? ''),
  )
  const response = await fetch(path, {
    method: route.method,
    signal: AbortSignal.timeout(15_000),
    ...(body !== undefined && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  }).catch(() => {
    throw new ApiFailure('offline')
  })

  if (!response.ok) {
    const failure = errorSchema.safeParse(await response.json().catch(() => null)).data
    if (response.status === 401 && route.access === 'session') sessionEnded()
    throw new ApiFailure(failure?.error ?? 'internal', failure?.fields)
  }
  if (!route.response) return undefined as RouteResponse<Name>
  const answer: unknown = await response.json().catch(() => {
    throw new ApiFailure('offline')
  })
  const result = route.response.safeParse(answer)
  if (!result.success) throw new ApiFailure('internal')
  return result.data as RouteResponse<Name>
}
