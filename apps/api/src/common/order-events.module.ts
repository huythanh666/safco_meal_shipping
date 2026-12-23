import { Global, Injectable, MessageEvent, Module } from '@nestjs/common';
import { RoleCode } from '@prisma/client';
import { Observable, Subject, interval, map, merge, filter } from 'rxjs';
import { AuthUser } from './auth-guards';

export type OrderRealtimeType =
  | 'CONNECTED'
  | 'HEARTBEAT'
  | 'ORDER_CREATED'
  | 'ORDER_UPDATED'
  | 'ORDER_ASSIGNED'
  | 'ORDER_CANCELLED';

export interface OrderEventPayload {
  type: OrderRealtimeType;
  orderId?: string;
  orderCode?: string;
  branchId?: string | null;
  status?: string;
  shipperId?: string | null;
  totalAmount?: number;
  timestamp: string;
}

@Injectable()
export class OrderEventsService {
  private readonly subject = new Subject<OrderEventPayload>();

  emit(event: Omit<OrderEventPayload, 'timestamp'>): void {
    this.subject.next({
      ...event,
      timestamp: new Date().toISOString(),
    });
  }

  private withHeartbeat(stream$: Observable<OrderEventPayload>): Observable<MessageEvent> {
    const connected$ = new Observable<OrderEventPayload>((subscriber) => {
      subscriber.next({ type: 'CONNECTED', timestamp: new Date().toISOString() });
      subscriber.complete();
    });

    const heartbeat$ = interval(25000).pipe(
      map(
        (): OrderEventPayload => ({
          type: 'HEARTBEAT',
          timestamp: new Date().toISOString(),
        }),
      ),
    );

    return merge(connected$, stream$, heartbeat$).pipe(
      map((payload): MessageEvent => ({ data: payload })),
    );
  }

  streamForUser(user: AuthUser): Observable<MessageEvent> {
    const filtered$ = this.subject.asObservable().pipe(
      filter((ev) => {
        if (user.role === RoleCode.SUPER_ADMIN) return true;
        if (user.role === RoleCode.SHIPPER) {
          return ev.shipperId === user.id;
        }
        return !user.branchId || ev.branchId === user.branchId;
      }),
    );
    return this.withHeartbeat(filtered$);
  }

  streamForOrder(orderId: string): Observable<MessageEvent> {
    const filtered$ = this.subject
      .asObservable()
      .pipe(filter((ev) => ev.orderId === orderId));
    return this.withHeartbeat(filtered$);
  }
}

@Global()
@Module({
  providers: [OrderEventsService],
  exports: [OrderEventsService],
})
export class OrderEventsModule {}
