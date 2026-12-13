// Redis executes the decision and all writes without interleaving another
// creation. Validate existing index types before writing: Lua errors do not
// roll back writes already made by the script.
export const CREATE_PRICE_ALERT_SCRIPT = `
local function readIndex(key)
  local kind = redis.call('TYPE', key).ok
  if kind == 'none' then return {}, false end
  if kind == 'set' then return redis.call('SMEMBERS', key), false end
  if kind ~= 'string' then error('Invalid alert index type') end

  -- Preserve existing legacy indexes as JSON arrays.
  -- Never count an unreadable index as an empty one.
  local raw = redis.call('GET', key)
  local ids = cjson.decode(raw)
  if type(ids) ~= 'table' or not string.match(raw, '^%s*%[') then
    error('Invalid legacy alert index')
  end
  for _, id in ipairs(ids) do
    if type(id) ~= 'string' then error('Invalid legacy alert ID') end
  end
  return ids, true
end

local pendingKey = KEYS[5]
if pendingKey then
  local pending = redis.call('GET', pendingKey)
  if not pending or cjson.decode(pending).ready ~= true then
    -- A transport retry reuses the same alert ID and serialized alert.
    -- A second POST gets a different ID and cannot pass this check.
    if redis.call('GET', KEYS[1]) ~= ARGV[1] then return {'unavailable'} end
  end
end

local function finish(status, detail)
  if pendingKey then redis.call('DEL', pendingKey) end
  return {status, detail}
end

local alert = cjson.decode(ARGV[1])
local limit = tonumber(ARGV[5])
local ids, legacyEmail = readIndex(KEYS[2])
local active = {}
for _, prior in ipairs(cjson.decode(ARGV[7])) do active[prior.id] = prior end
for _, id in ipairs(ids) do
  if not active[id] then active[id] = false end
end

local count = 0
local duplicate = nil
local alreadyWritten = false
for id, mirror in pairs(active) do
  local raw = redis.call('GET', ARGV[2] .. id)
  local prior = mirror
  if raw then prior = cjson.decode(raw) end
  if prior and prior.active == true then
    if id == alert.id and raw == ARGV[1] then
      alreadyWritten = true
    else
      count = count + 1
      if prior.from == alert.from and prior.to == alert.to and prior.cabin == alert.cabin then
        duplicate = id
      end
    end
  end
end

if alreadyWritten then return finish('created', count) end
if limit >= 0 and count >= limit then return finish('limit', count) end
if ARGV[6] == '1' and duplicate then return finish('duplicate', duplicate) end
if redis.call('EXISTS', KEYS[1]) == 1 then error('Alert ID already exists') end

local routeIds, legacyRoute = readIndex(KEYS[3])
-- The global route list can still be a legacy JSON array too.
local allRoutes, legacyAll = readIndex(KEYS[4])

local function appendedJson(values)
  values[#values + 1] = alert.id
  return cjson.encode(values)
end
local emailJson = legacyEmail and appendedJson(ids)
local routeJson = legacyRoute and appendedJson(routeIds)

local function writeIndex(key, json)
  if json then
    redis.call('SET', key, json, 'EX', ARGV[3])
  else
    redis.call('SADD', key, alert.id)
    redis.call('EXPIRE', key, ARGV[3])
  end
end

redis.call('SET', KEYS[1], ARGV[1], 'EX', ARGV[3])
writeIndex(KEYS[2], emailJson)
writeIndex(KEYS[3], routeJson)
if legacyAll then
  local known = false
  for _, known_route in ipairs(allRoutes) do
    if known_route == ARGV[4] then known = true end
  end
  if not known then
    allRoutes[#allRoutes + 1] = ARGV[4]
    redis.call('SET', KEYS[4], cjson.encode(allRoutes))
  end
else
  redis.call('SADD', KEYS[4], ARGV[4])
end
return finish('created', count)
`;
