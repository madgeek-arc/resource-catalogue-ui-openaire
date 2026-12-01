// Only in resource-catalogue-ui-openaire (see ../.sync-exceptions): the services' OpenAIRE and Scholarly Node channels.
import {ChangeDetectionStrategy, Component, forwardRef, input} from '@angular/core';
import {ControlValueAccessor, NG_VALUE_ACCESSOR} from '@angular/forms';
import {HttpErrorResponse} from '@angular/common/http';
import {NgOptionComponent, NgSelectComponent} from '@ng-select/ng-select';
import {TestBed} from '@angular/core/testing';
import {provideRouter, Router, RouterOutlet} from '@angular/router';
import {of, throwError} from 'rxjs';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {ResourceService} from '../../../services/resource.service';
import {AllServicesDashboardComponent} from './all-services.component';

@Component({
  imports: [RouterOutlet],
  template: '<router-outlet />',
  changeDetection: ChangeDetectionStrategy.OnPush
})
class AppHostComponent {}

// ng-select ships prebuilt and loads a second copy of Angular core under Vitest; these stand in for it.
@Component({
  selector: 'ng-select',
  template: '<ng-content />',
  providers: [{provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => NgSelectStubComponent), multi: true}]
})
class NgSelectStubComponent implements ControlValueAccessor {
  readonly items = input<unknown[]>();
  writeValue() { /* not needed */ }
  registerOnChange() { /* not needed */ }
  registerOnTouched() { /* not needed */ }
}

@Component({selector: 'ng-option', template: '<ng-content />'})
class NgOptionStubComponent {
  readonly value = input<unknown>();
}

const serviceBundle = (id: string, name: string, properties?: {channels?: string[]}) =>
  ({id, status: 'approved', active: true, metadata: {}, properties, service: {id, name, logo: '', extras: {}}});
const page = (results: unknown[]) => ({total: results.length, from: 0, results, facets: []});

describe('admin services list channels', () => {
  let services: ReturnType<typeof vi.fn>;
  let setChannel: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    services = vi.fn(() => of(page([
      serviceBundle('argos', 'Argos', {channels: ['oa']}),
      serviceBundle('connect', 'Connect', {channels: ['oa', 'node']}),
      serviceBundle('bare', 'Bare')
    ])));
    setChannel = vi.fn(() => of(['oa', 'node']));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{path: 'admin/services', component: AllServicesDashboardComponent}]),
        {
          provide: ResourceService, useValue: {
            getNewVocabulariesByType: () => of([]),
            getBundleOfServices: services,
            setServiceChannel: setChannel
          }
        }
      ]
    });
    TestBed.overrideComponent(AllServicesDashboardComponent, {
      remove: {imports: [NgSelectComponent, NgOptionComponent]},
      add: {imports: [NgSelectStubComponent, NgOptionStubComponent]}
    });
  });

  const open = async () => {
    const fixture = TestBed.createComponent(AppHostComponent);
    const settle = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/admin/services');
    await settle();
    const root: HTMLElement = fixture.nativeElement;
    // A menu link's words: its own text, without its icon's ligature name or the comments Angular leaves for @if.
    const label = (a: Element) => [...a.childNodes].filter(node => node.nodeType === Node.TEXT_NODE)
      .map(node => node.textContent).join('').trim();
    const cards = () => [...root.querySelectorAll('.service-list-card-dashboard')];
    const menu = (card: Element) => [...card.querySelectorAll('[uk-dropdown] a')];
    const item = (card: Element, text: string) => menu(card).find(a => label(a) === text) as HTMLAnchorElement;
    return {root, settle, cards, menu: (card: Element) => menu(card).map(label), item};
  };

  it('offers to remove a service from the channels it is on and to add it to the others', async () => {
    const {cards, menu} = await open();

    expect(menu(cards()[0])).toEqual(['Deactivate', 'Remove from OpenAIRE', 'Add to Scholarly Node', 'Delete']);
    expect(menu(cards()[1])).toEqual(['Deactivate', 'Remove from OpenAIRE', 'Remove from Scholarly Node', 'Delete']);
    expect(menu(cards()[2])).toEqual(['Deactivate', 'Add to OpenAIRE', 'Add to Scholarly Node', 'Delete']);
  });

  it('removes from a channel the service is on, adds to one it is not on, and shows the page again', async () => {
    const {cards, item, settle} = await open();

    item(cards()[0], 'Remove from OpenAIRE').click();
    await settle();
    expect(setChannel).toHaveBeenLastCalledWith('argos', 'oa', false);
    expect(services).toHaveBeenCalledTimes(2);

    item(cards()[0], 'Add to Scholarly Node').click();
    await settle();
    expect(setChannel).toHaveBeenLastCalledWith('argos', 'node', true);
    expect(services).toHaveBeenCalledTimes(3);
  });

  it('shows the server\'s reason when a change fails', async () => {
    setChannel.mockReturnValue(throwError(() => new HttpErrorResponse({status: 403, statusText: 'Forbidden',
      error: {title: 'Forbidden', status: 403, detail: 'Cannot remove the last channel'}})));
    const {root, cards, item, settle} = await open();

    item(cards()[0], 'Remove from OpenAIRE').click();
    await settle();

    expect(root.querySelector('[role="alert"]')!.textContent).toContain('Cannot remove the last channel');
    expect(services).toHaveBeenCalledTimes(1);
  });
});
