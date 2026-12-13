-- Atlasforge API layer: the only functions the Rust core calls.
-- All knowledge of Path of Building internals lives here, so when upstream
-- refactors something, this is the one file to fix.

local function stripColors(s)
	return (tostring(s):gsub("%^x%x%x%x%x%x%x", ""):gsub("%^%d", ""))
end

local function isFinite(v)
	return type(v) == "number" and v == v and v ~= math.huge and v ~= -math.huge
end

local function requireCalculated()
	if not (build and build.calcsTab and build.calcsTab.mainOutput) then
		error("no calculated build is loaded")
	end
end

function af_new_build()
	newBuild()
	requireCalculated()
end

function af_load_xml(xmlText, name)
	loadBuildFromXML(xmlText, name or "Imported build")
	requireCalculated()
end

-- Forces a full recalculation, as PoB does after any change.
function af_recalc()
	requireCalculated()
	build.buildFlag = true
	runCallback("OnFrame")
end

function af_stats()
	requireCalculated()
	local output = build.calcsTab.mainOutput
	local player = build.calcsTab.mainEnv and build.calcsTab.mainEnv.player
	local mainSkill = player and player.mainSkill
	local skillFlags = mainSkill and mainSkill.activeEffect and mainSkill.activeEffect.statSet
		and mainSkill.activeEffect.statSet.skillFlags or { }

	local result = { character = { }, display = { }, output = { } }

	result.character.level = build.characterLevel
	if build.spec then
		result.character.class_name = build.spec.curClassName
		local ascendancy = build.spec.curAscendClassName
		if ascendancy and ascendancy ~= "None" then
			result.character.ascendancy = ascendancy
		end
	end
	if mainSkill and mainSkill.activeEffect and mainSkill.activeEffect.grantedEffect then
		result.character.main_skill = mainSkill.activeEffect.grantedEffect.name
	end

	-- The sidebar stats, using the same visibility rules as PoB's sidebar.
	local seen = { }
	local group = 0
	for _, stat in ipairs(build.displayStats or { }) do
		local flagOk = (not stat.flag or skillFlags[stat.flag]) and not (stat.notFlag and skillFlags[stat.notFlag])
		if next(stat) == nil then
			-- An empty entry is PoB's separator between stat groups.
			group = group + 1
		elseif stat.stat and not stat.hideStat and flagOk then
			local key = stat.stat .. (stat.childStat or "")
			local value = output[stat.stat]
			if stat.childStat and type(value) == "table" then
				value = value[stat.childStat]
			end
			if isFinite(value) and not seen[key] then
				local visible
				if stat.condFunc then
					local ok, res = pcall(stat.condFunc, value, output)
					visible = ok and res
				else
					visible = value ~= 0
				end
				if visible then
					seen[key] = true
					table.insert(result.display, {
						key = key,
						label = stripColors(stat.label or stat.stat),
						value = value,
						fmt = stat.fmt,
						-- How PoB scales the raw value for display (the value itself stays raw).
						scale = (stat.pc and "percent") or (stat.mod and "modifier") or nil,
						group = group,
						-- PoB's game colour for the label (life red, fire orange...), as #RRGGBB.
						color = stat.color and stat.color:match("^%^x(%x%x%x%x%x%x)$")
							and ("#" .. stat.color:sub(3)) or nil,
					})
				end
			end
		end
	end

	-- Every numeric top-level output value, for reference tests and the MCP server.
	for key, value in pairs(output) do
		if type(key) == "string" and isFinite(value) then
			result.output[key] = value
		end
	end

	return result
end
