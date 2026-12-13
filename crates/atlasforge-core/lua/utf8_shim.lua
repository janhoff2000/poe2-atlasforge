-- Pure-Lua stand-in for the native 'lua-utf8' module that Path of Building loads.
-- The native DLL is built against PoB's own lua51.dll and cannot be loaded into
-- the LuaJIT that Atlasforge embeds, so we provide the few functions PoB uses.
-- Engine code only needs these for number formatting (ASCII), so byte-based
-- find/gsub/match are equivalent; sub/reverse/len/next are UTF-8 aware.

local M = {}

local charPattern = "[%z\1-\127\194-\244][\128-\191]*"

local function chars(s)
	local t = {}
	for c in s:gmatch(charPattern) do
		t[#t + 1] = c
	end
	return t
end

function M.len(s)
	return #chars(s)
end

function M.reverse(s)
	local t = chars(s)
	local n = #t
	for i = 1, math.floor(n / 2) do
		t[i], t[n - i + 1] = t[n - i + 1], t[i]
	end
	return table.concat(t)
end

function M.sub(s, i, j)
	local t = chars(s)
	local n = #t
	i = i or 1
	j = j or -1
	if i < 0 then i = n + i + 1 end
	if j < 0 then j = n + j + 1 end
	if i < 1 then i = 1 end
	if j > n then j = n end
	if i > j then return "" end
	return table.concat(t, "", i, j)
end

-- Byte position of the next (dir >= 0) or previous (dir < 0) character start.
function M.next(s, i, dir)
	local function isContinuation(pos)
		local b = s:byte(pos)
		return b and b >= 128 and b < 192
	end
	local pos = i or 0
	if (dir or 1) >= 0 then
		pos = pos + 1
		while pos <= #s and isContinuation(pos) do pos = pos + 1 end
		if pos > #s then return nil end
	else
		pos = pos - 1
		while pos >= 1 and isContinuation(pos) do pos = pos - 1 end
		if pos < 1 then return nil end
	end
	return pos
end

M.find = string.find
M.gsub = string.gsub
M.match = string.match
M.gmatch = string.gmatch
M.format = string.format
M.lower = string.lower
M.upper = string.upper

package.preload["lua-utf8"] = function() return M end
