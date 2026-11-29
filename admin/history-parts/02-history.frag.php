    <form method="get" class="lc-rpt-filters" id="lc-history-form">
        <div class="lc-rpt-filter-row">
            <div class="lc-rpt-filter-pills">
                <button type="button" class="lc-rpt-add-filter" id="lc-rpt-toggle-filters" aria-expanded="false" aria-controls="lc-rpt-filter-controls">
                    <i class="ti ti-plus"></i> Add filter
                </button>
                <span class="lc-rpt-pill is-active"><strong>Date</strong> is <?= lc_sanitize($periodLabels[$period]) ?></span>
                <?php if ($agentFilter > 0): ?>
                    <?php
                    $agentPill = 'Agent';
                    foreach ($agents as $ag) {
                        if ((int) $ag['id'] === $agentFilter) {
                            $agentPill = (string) $ag['name'];
                            break;
                        }
                    }
                    ?>
                    <span class="lc-rpt-pill"><strong>Agent</strong> is <?= lc_sanitize($agentPill) ?></span>
                <?php endif; ?>
                <?php if ($brandFilter > 0 && $agentBrandId === null): ?>
                    <?php
                    $brandPill = 'Brand';
                    foreach ($brands as $brand) {
                        if ((int) $brand['id'] === $brandFilter) {
                            $brandPill = (string) $brand['name'];
                            break;
                        }
                    }
                    ?>
                    <span class="lc-rpt-pill"><strong>Brand</strong> is <?= lc_sanitize($brandPill) ?></span>
                <?php endif; ?>
            </div>
        </div>
        <div class="lc-rpt-filter-controls" id="lc-rpt-filter-controls" hidden>
            <label class="lc-rpt-select-label">
                <span>Period</span>
                <select name="period" id="lc-history-period" aria-label="Date period">
                    <option value="today"<?= $period === 'today' ? ' selected' : '' ?>>Today</option>
                    <option value="week"<?= $period === 'week' ? ' selected' : '' ?>>Last 7 days</option>
                    <option value="month"<?= $period === 'month' ? ' selected' : '' ?>>Last 30 days</option>
                    <option value="overall"<?= $period === 'overall' ? ' selected' : '' ?>>Overall</option>
                </select>
            </label>
            <?php if ($agentBrandId === null && !empty($brands)): ?>
            <label class="lc-rpt-select-label">
                <span>Brand</span>
                <select name="brand" id="lc-history-brand" aria-label="Brand">
                    <option value="0">All brands</option>
                    <?php foreach ($brands as $brand): ?>
                        <option value="<?= (int) $brand['id'] ?>"<?= $brandFilter === (int) $brand['id'] ? ' selected' : '' ?>><?= lc_sanitize($brand['name']) ?></option>
                    <?php endforeach; ?>
                </select>
            </label>
            <?php endif; ?>
            <label class="lc-rpt-select-label">
                <span>Agent</span>
                <select name="agent" id="lc-history-agent" aria-label="Agent">
                    <option value="0">All agents</option>
                    <?php foreach ($agents as $ag): ?>
                        <option value="<?= (int) $ag['id'] ?>"<?= $agentFilter === (int) $ag['id'] ? ' selected' : '' ?>><?= lc_sanitize($ag['name']) ?></option>
                    <?php endforeach; ?>
                </select>
            </label>
            <button type="submit" class="lc-rpt-btn lc-rpt-btn-primary"><i class="ti ti-check"></i> Apply</button>
        </div>
    </form>

    <section class="lc-rpt-card lc-rpt-card-chart">
        <div class="lc-rpt-card-head">
            <div>
                <h2 class="lc-rpt-card-title">Total chats <i class="ti ti-info-circle" title="Chats started in the selected period"></i></h2>
                <p class="lc-rpt-total" id="lc-rpt-total"><?= (int) $totalChats ?></p>
            </div>
        </div>
        <div class="lc-rpt-chart" id="lc-rpt-chart" data-chart-top="<?= (int) $chartTop ?>">
            <div class="lc-rpt-chart-y" aria-hidden="true">
                <?php foreach ($chartTicks as $tick): ?>
                    <span><?= (int) $tick ?></span>
                <?php endforeach; ?>
            </div>
            <div class="lc-rpt-chart-plot">
                <div class="lc-rpt-chart-grid" aria-hidden="true">
                    <?php foreach ($chartTicks as $tick): ?>
                        <div class="lc-rpt-chart-grid-line"></div>
                    <?php endforeach; ?>
                </div>
                <div class="lc-rpt-chart-bars">
                    <?php foreach ($chart as $bar):
                        $pct = $chartTop > 0 ? min(100, round(((int) $bar['count'] / $chartTop) * 100, 2)) : 0;
                        $count = (int) $bar['count'];
                        $full = (string) ($bar['full_label'] ?? $bar['label']);
                        ?>
                        <div class="lc-rpt-bar-wrap"
                             data-label="<?= lc_sanitize($full) ?>"
                             data-count="<?= $count ?>"
                             tabindex="0">
                            <div class="lc-rpt-bar-track">
                                <div class="lc-rpt-bar<?= $count === 0 ? ' is-zero' : '' ?>" style="height: <?= $pct ?>%"></div>
                            </div>
                            <span class="lc-rpt-bar-label"><?= lc_sanitize($bar['label']) ?></span>
                        </div>
                    <?php endforeach; ?>
                </div>
            </div>
        </div>
    </section>

    <section class="lc-rpt-card" id="lc-rpt-breakdown">
        <div class="lc-rpt-card-head lc-rpt-card-head-row">
            <h2 class="lc-rpt-card-title"><button type="button" class="lc-rpt-collapse" data-target="lc-rpt-breakdown-body" aria-expanded="true"><i class="ti ti-chevron-down"></i> Total chats breakdown</button></h2>
            <button type="button" class="lc-rpt-btn lc-rpt-btn-sm" id="lc-rpt-export-breakdown"><i class="ti ti-file-spreadsheet"></i> Export CSV</button>
        </div>
        <div class="lc-rpt-card-body" id="lc-rpt-breakdown-body">
            <div class="lc-rpt-table-wrap">
                <table class="lc-rpt-table" id="lc-rpt-breakdown-table">
                    <thead>
                        <tr>
                            <th>Series</th>
                            <?php foreach ($chart as $bar): ?>
                                <th><?= lc_sanitize($bar['header'] ?? $bar['label']) ?></th>
                            <?php endforeach; ?>
                            <th>Total</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr>
                            <td>Total chats</td>
                            <?php foreach ($chart as $bar): ?>
                                <td><?= (int) $bar['count'] ?></td>
                            <?php endforeach; ?>
                            <td><strong><?= (int) $totalChats ?></strong></td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>
    </section>
