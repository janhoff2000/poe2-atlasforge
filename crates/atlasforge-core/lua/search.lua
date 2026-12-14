local function better(a, b)
	if a.score ~= b.score then return a.score > b.score end
	if a.cost ~= b.cost then return a.cost < b.cost end
	if #a.nodes ~= #b.nodes then return #a.nodes < #b.nodes end
	return a.key < b.key
end

local function jointCost(nodes, budget)
	local counts = { [0] = 0, budget[1].used, budget[2].used }
	for _, node in ipairs(nodes) do
		local mode = node.allocMode or 0
		counts[mode] = counts[mode] + 1
	end
	if counts[1] > budget[1].max or counts[2] > budget[2].max then return end
	return counts[0] + math.max(counts[1], counts[2], budget.highest) - budget.highest
end

local function extend(parent, action, request, seen)
	if action.path then
		if not request.joint and #parent.nodes >= request.points then return end
	else
		if #parent.gems >= request.supports then return end
		for _, gem in ipairs(parent.gems) do
			if action.conflicts[gem.id] then return end
		end
	end
	local nodes, gems = { unpack(parent.nodes) }, { unpack(parent.gems) }
	local present, key = {}, {}
	if action.path then
		for i, node in ipairs(nodes) do present[node.id] = i end
		for i, node in ipairs(action.path) do
			local index = present[node.id]
			if not index then
				nodes[#nodes + 1] = node
			elseif request.joint then
				local previous = nodes[index].allocMode or 0
				if previous ~= 0 and previous ~= (node.allocMode or 0) then
					if not action.shared or i > action.prefix then return end
					for j = 1, i do
						local shared = action.shared[j]
						local pos = present[shared.id]
						if not pos then return end
						nodes[pos] = shared
					end
				end
			end
		end
		if #nodes == #parent.nodes then return end
	else
		gems[#gems + 1] = action
	end
	local cost = #nodes
	if request.joint then cost = jointCost(nodes, request.joint) end
	if not cost or cost > request.points then return end
	for _, node in ipairs(nodes) do key[#key + 1] = "n" .. node.id .. ":" .. (node.allocMode or 0) end
	for _, gem in ipairs(gems) do key[#key + 1] = "g" .. gem.id end
	table.sort(key)
	local hash = table.concat(key, "|")
	if seen and seen[hash] then return end
	return { nodes = nodes, gems = gems, key = hash, cost = cost + #gems, action = action,
		branch = action.path and (action.mode or 0) .. ":" .. action.path[1].id or parent.branch }
end

local function diverse(entries, limit)
	if #entries <= limit then return entries end
	local selected, taken, branches = {}, {}, {}
	local function add(entry)
		if not taken[entry] and #selected < limit then
			selected[#selected + 1] = entry
			taken[entry] = true
			branches[entry.branch or "supports"] = true
		end
	end
	for i = 1, math.floor(limit / 2) do add(entries[i]) end
	local efficient
	for _, entry in ipairs(entries) do
		if entry.branch and (not efficient or entry.score / math.max(1, entry.cost) > efficient.score / math.max(1, efficient.cost)) then
			efficient = entry
		end
	end
	if efficient then add(efficient) end
	for _, entry in ipairs(entries) do
		if not branches[entry.branch or "supports"] then add(entry) end
	end
	for _, entry in ipairs(entries) do add(entry) end
	return selected
end

local function selectBeam(entries, width, joint)
	if not joint or #entries <= width then return diverse(entries, width) end
	local pools, result = { {}, {}, {}, {} }, {}
	for _, entry in ipairs(entries) do
		local pool = pools[(entry.action.mode or 3) + 1]
		pool[#pool + 1] = entry
	end
	local quota = math.floor(width / 4)
	local included = {}
	for _, pool in ipairs(pools) do
		for _, entry in ipairs(diverse(pool, quota)) do
			included[entry] = true
			result[#result + 1] = entry
		end
	end
	for _, entry in ipairs(entries) do
		if #result >= width then break end
		if not included[entry] then result[#result + 1] = entry end
	end
	return result
end

local function shortlist(entries, width, joint)
	local paths, gems, actions = {}, {}, {}
	for _, entry in ipairs(entries) do
		local pool = entry.action.path and paths or gems
		pool[#pool + 1] = entry
	end
	paths = selectBeam(paths, width * 3, joint)
	for i = 1, math.max(#paths, math.min(#gems, width * 2)) do
		if paths[i] then actions[#actions + 1] = paths[i].action end
		if gems[i] and i <= width * 2 then actions[#actions + 1] = gems[i].action end
	end
	return actions
end

return function(request, baseline, actions, calculate, cancelled, now)
	local start = now()
	local report = { tested = 0, exhaustive = true, cancelled = false, candidates = #actions, baseline = baseline }
	local scale = {}
	for i, goal in ipairs(request.goals) do
		scale[i] = goal.weight / math.max(math.abs(baseline[i]), 1)
	end
	local seen, best, seeds = {}, {}, {}
	local root = { nodes = {}, gems = {} }
	local beam = { root }
	local allActions = actions
	local guidedTime = request.exhaustive and math.min(10000, request.time_ms * 0.35) or request.time_ms
	local missingValues = false
	local depthLimit = request.points + request.supports
	if request.joint then depthLimit = request.joint.depth + request.supports end
	local function expandable(entry)
		return #entry.nodes < depthLimit - request.supports or #entry.gems < request.supports
	end
	local function evaluate(candidate)
		local cached = seeds[candidate.key]
		if cached then
			candidate.values, candidate.score = cached.values, cached.score
			return candidate.values ~= nil
		end
		local values = calculate(candidate)
		report.tested = report.tested + 1
		if not values then
			if values == nil then missingValues = true end
			report.exhaustive = false
			return false
		end
		local score = 0
		for i, value in ipairs(values) do
			score = score + (value - baseline[i]) * scale[i]
		end
		candidate.values, candidate.score = values, score
		if score > 0 and (#best < 3 or better(candidate, best[3])) then
			best[#best + 1] = candidate
			table.sort(best, better)
			best[4] = nil
		end
		return true
	end
	local function stopped(cutoff)
		report.cancelled = cancelled()
		if report.cancelled or now() >= cutoff then
			report.exhaustive = false
			return true
		end
	end
	local function fillBudget(entries)
		local limit = start + guidedTime * 0.75
		local starts = diverse(entries, 12)
		for _, entry in ipairs(starts) do
			local plan = entry
			for i, option in ipairs(entries) do
				if i % 32 == 1 and stopped(limit) then return end
				if not expandable(plan) then break end
				plan = extend(plan, option.action, request) or plan
			end
			if not seen[plan.key] and not seeds[plan.key] then
				if stopped(limit) then return end
				evaluate(plan)
				seeds[plan.key] = plan
			end
		end
	end
	local function complete()
		local paths, gems = {}, {}
		for _, action in ipairs(allActions) do
			local list = action.path and paths or gems
			list[#list + 1] = action
		end
		local deadline = start + request.time_ms
		local function visit(parent, firstGem)
			if #parent.gems < request.supports then
				for i = firstGem, #gems do
					if stopped(deadline) then return true end
					local candidate = extend(parent, gems[i], request)
					if candidate then
						if not seen[candidate.key] then evaluate(candidate) end
						if visit(candidate, i + 1) then return true end
					end
				end
			end
			if firstGem > 1 or #parent.nodes >= depthLimit - request.supports then return end
			for _, action in ipairs(paths) do
				if stopped(deadline) then return true end
				local candidate = extend(parent, action, request)
				if candidate and seen[candidate.key] ~= "expanded" then
					if not seen[candidate.key] then evaluate(candidate) end
					seen[candidate.key] = "expanded"
					if visit(candidate, 1) then return true end
				end
			end
		end
		local interrupted = visit(root, 1)
		report.exhaustive = not interrupted and not missingValues
	end
	local width = guidedTime >= 30000 and math.min(128, math.floor(math.sqrt(guidedTime / 10)))
		or guidedTime >= 10000 and 24 or guidedTime >= 3000 and 12 or 8
	for depth = 1, depthLimit do
		local nextBeam = {}
		local cutoff = start + guidedTime * (0.45 + 0.55 * math.min(1, depth / math.min(6, depthLimit)))
		local limited = false
		for _, action in ipairs(actions) do
			for _, parent in ipairs(beam) do
				local candidate = extend(parent, action, request, seen)
				if candidate then
					if stopped(cutoff) then
						limited = true
						break
					end
					seen[candidate.key] = "scored"
					if evaluate(candidate) and (depth == 1 or expandable(candidate)) then
						nextBeam[#nextBeam + 1] = candidate
					end
				end
			end
			if limited then break end
		end
		if report.cancelled or #nextBeam == 0 or depth == depthLimit then break end
		table.sort(nextBeam, better)
		if depth == 1 then
			if request.strategy == "rebuild" or request.points > 40 then
				fillBudget(nextBeam)
				if report.cancelled then break end
			end
			actions = shortlist(nextBeam, width, request.joint)
			if #actions < report.candidates then report.exhaustive = false end
			local parents = {}
			for _, entry in ipairs(nextBeam) do
				if expandable(entry) then
					parents[#parents + 1] = entry
				end
			end
			nextBeam = parents
		end
		beam = selectBeam(nextBeam, width, request.joint)
		if #beam < #nextBeam then report.exhaustive = false end
		if #beam == 0 then break end
	end
	if request.exhaustive and not report.cancelled and not report.exhaustive then complete() end
	return report, best
end
