    <section class="lc-rpt-card" id="lc-rpt-heatmap-card">
        <div class="lc-rpt-card-head lc-rpt-card-head-row">
            <h2 class="lc-rpt-card-title">
                <button type="button" class="lc-rpt-collapse" data-target="lc-rpt-heatmap-body" aria-expanded="true">
                    <i class="ti ti-chevron-down"></i> Total chats heatmap
                </button>
                <i class="ti ti-info-circle" title="<?= $period === 'overall' ? 'Last 30 days. The closed list below is every chat.' : 'Chat starts by hour of day' ?>"></i>
            </h2>
            <button type="button" class="lc-rpt-btn lc-rpt-btn-sm" id="lc-rpt-export-heatmap"><i class="ti ti-download"></i> Export CSV</button>
        </div>
        <div class="lc-rpt-card-body" id="lc-rpt-heatmap-body">
            <?php
            $heatDays = $heatmap['days'] ?? [];
            $heatHours = $heatmap['hours'] ?? range(0, 23);
            $heatMax = max(1, (int) ($heatmap['max'] ?? 1));
            $heatCols = max(1, count($heatDays));
            $legendSteps = 5;
            ?>
            <div class="lc-heat" id="lc-rpt-heatmap" style="--heat-cols: <?= (int) $heatCols ?>; --heat-max: <?= (int) $heatMax ?>;">
                <div class="lc-heat-ylabels" aria-hidden="true">
                    <span class="lc-heat-values">Values</span>
                    <div class="lc-heat-ylabels-inner">
                        <?php foreach ([0, 3, 6, 9, 12, 15, 18, 21] as $slot): ?>
                            <span class="lc-heat-ytick" style="--slot: <?= (int) ($slot / 3) ?>"><?= lc_sanitize($slotLabel((int) $slot)) ?></span>
                        <?php endforeach; ?>
                    </div>
                </div>
                <div class="lc-heat-main">
                    <div class="lc-heat-xlabels">
                        <?php foreach ($heatDays as $day):
                            $dObj = DateTimeImmutable::createFromFormat('Y-m-d', $day) ?: null;
                            $hLabel = $dObj ? $dObj->format('d M') : $day;
                            ?>
                            <span><?= lc_sanitize($hLabel) ?></span>
                        <?php endforeach; ?>
                    </div>
                    <div class="lc-heat-grid" role="grid" aria-label="Total chats heatmap">
                        <?php foreach ($heatHours as $hour):
                            $hour = (int) $hour;
                            $nextHour = ($hour + 1) % 24;
                            $isBandStart = ($hour % 3) === 0;
                            foreach ($heatDays as $day):
                                $val = (int) ($heatmap['matrix'][$day][$hour] ?? 0);
                                if ($val <= 0) {
                                    $level = 0;
                                } elseif ($heatMax <= 1) {
                                    $level = 5;
                                } else {
                                    $level = max(1, (int) ceil(($val / $heatMax) * $legendSteps));
                                }
                                $dayObj = DateTimeImmutable::createFromFormat('Y-m-d', $day);
                                $dayNice = $dayObj ? $dayObj->format('j M Y') : $day;
                                $tip = $dayNice . ' · ' . $slotLabel($hour) . ' – ' . $slotLabel($nextHour === 0 ? 0 : $nextHour);
                                ?>
                                <button type="button"
                                    class="lc-heat-cell<?= $val > 0 ? ' has-value' : '' ?><?= $isBandStart ? ' is-band-start' : '' ?>"
                                    data-label="<?= lc_sanitize($tip) ?>"
                                    data-count="<?= $val ?>"
                                    data-level="<?= $level ?>"
                                    aria-label="<?= lc_sanitize($tip . ': ' . $val . ' chats') ?>">
                                    <span class="lc-heat-pill"></span>
                                </button>
                            <?php endforeach;
                        endforeach; ?>
                    </div>
                </div>
            </div>
            <div class="lc-heat-legend" aria-label="Heatmap color scale">
                <div class="lc-heat-legend-bar">
                    <?php for ($i = 1; $i <= 5; $i++): ?>
                        <span class="lc-heat-legend-seg" data-level="<?= $i ?>"></span>
                    <?php endfor; ?>
                </div>
                <div class="lc-heat-legend-ticks">
                    <?php
                    for ($i = 0; $i <= 5; $i++) {
                        $tick = $i === 0 ? 1 : (int) max(1, (int) round(($heatMax * $i) / 5));
                        echo '<span>' . $tick . '</span>';
                    }
                    ?>
                </div>
            </div>
        </div>
    </section>

    <section class="lc-rpt-card" id="lc-rpt-closed"
             data-period="<?= lc_sanitize($period) ?>"
             data-brand="<?= (int) $brandFilter ?>"
             data-agent="<?= (int) $agentFilter ?>">
        <div class="lc-rpt-card-head lc-rpt-card-head-row">
            <h2 class="lc-rpt-card-title"><button type="button" class="lc-rpt-collapse" data-target="lc-rpt-closed-body" aria-expanded="true"><i class="ti ti-chevron-down"></i> Closed chats</button></h2>
            <div class="lc-rpt-closed-tools">
                <label class="lc-rpt-closed-search">
                    <i class="ti ti-search" aria-hidden="true"></i>
                    <input type="search" id="lc-closed-q" placeholder="Search name, phone, email..." autocomplete="off" aria-label="Search closed chats">
                </label>
                <a href="<?= lc_admin_url('chats') ?>" class="lc-rpt-btn lc-rpt-btn-sm"><i class="ti ti-inbox"></i> Live Inbox</a>
            </div>
        </div>
        <div class="lc-rpt-card-body" id="lc-rpt-closed-body">
            <div class="lc-rpt-table-wrap">
                <table class="lc-rpt-table lc-rpt-table-closed">
                    <thead>
                        <tr>
                            <th>Name</th>
                            <th>Email</th>
                            <th>Phone</th>
                            <th>Date</th>
                            <th>IP</th>
                            <th>Agent</th>
                            <th>Duration</th>
                            <th>Ticket</th>
                            <th></th>
                        </tr>
                    </thead>
                    <tbody id="lc-closed-body">
                        <tr>
                            <td colspan="9" class="lc-rpt-loading-cell">
                                <span class="lc-rpt-loading"><i class="ti ti-loader-2" aria-hidden="true"></i> Loading closed chats…</span>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
            <div class="lc-rpt-empty" id="lc-closed-empty" hidden>No closed chats in this period.</div>
            <div class="lc-traffic-pager lc-rpt-closed-pager" id="lc-closed-pager" hidden>
                <p class="lc-traffic-pager-meta" id="lc-closed-pager-meta">Showing 0 of 0</p>
                <div class="lc-traffic-pager-controls">
                    <label class="lc-traffic-page-size">
                        <span>Rows</span>
                        <select id="lc-closed-page-size" aria-label="Rows per page">
                            <option value="10" selected>10</option>
                            <option value="25">25</option>
                            <option value="50">50</option>
                        </select>
                    </label>
                    <div class="lc-traffic-pager-btns">
                        <button type="button" class="lc-btn lc-btn-secondary lc-btn-sm" id="lc-closed-prev" aria-label="Previous page">
                            <i class="ti ti-chevron-left"></i>
                        </button>
                        <span class="lc-traffic-pager-pages" id="lc-closed-pager-pages">1 / 1</span>
                        <button type="button" class="lc-btn lc-btn-secondary lc-btn-sm" id="lc-closed-next" aria-label="Next page">
                            <i class="ti ti-chevron-right"></i>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    </section>

    <p class="lc-rpt-foot">
        This report was generated on <strong><?= lc_sanitize($generatedAt) ?></strong>.
        All reports are displayed in your local time.
    </p>
</div>

<div class="lc-rpt-tip" id="lc-rpt-tip" hidden></div>
