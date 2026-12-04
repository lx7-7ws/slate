package com.chatclone.common;

/**
 * 雪花 ID：41 位时间戳 + 10 位机器号 + 12 位序列。
 * 主键由应用生成而不是数据库自增，方便后续分库分表和双写迁移。
 */
public final class IdGen {

    private static final long EPOCH = 1700000000000L;
    private static final int WORKER_BITS = 10;
    private static final int SEQ_BITS = 12;
    private static final long MAX_SEQ = ~(-1L << SEQ_BITS);
    private static final long WORKER_ID = 1L;

    private static long lastTs = -1L;
    private static long seq = 0L;

    private IdGen() {
    }

    public static synchronized long next() {
        long ts = System.currentTimeMillis();
        if (ts < lastTs) {
            ts = lastTs;
        }
        if (ts == lastTs) {
            seq = (seq + 1) & MAX_SEQ;
            if (seq == 0) {
                while (ts <= lastTs) {
                    ts = System.currentTimeMillis();
                }
            }
        } else {
            seq = 0;
        }
        lastTs = ts;
        return ((ts - EPOCH) << (WORKER_BITS + SEQ_BITS)) | (WORKER_ID << SEQ_BITS) | seq;
    }
}
